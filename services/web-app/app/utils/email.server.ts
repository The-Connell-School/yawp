import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2'
import { renderAsync } from '@react-email/components'
import { type ReactElement } from 'react'
import { z } from 'zod'
import { shouldUsePreviewEmailCapture } from './preview-email-capture.server'
import {
	emailDeliveryDiagnostic,
	safeEmailProviderErrorPayload,
} from './email-delivery-error.server'
import {
	buildSafeEmailLogSummary,
	canLogFullEmailBody,
} from './email-log.server'
import {
	createTriggeredEmailLog,
	markEmailLogProviderAccepted,
	type EmailAuditContext,
} from './email-audit.server'

const resendErrorSchema = z.union([
	z.object({
		name: z.string(),
		message: z.string(),
		statusCode: z.number(),
	}),
	z.object({
		name: z.literal('UnknownError'),
		message: z.literal('Unknown Error'),
		statusCode: z.literal(500),
		cause: z.any(),
	}),
])
type ResendError = z.infer<typeof resendErrorSchema>

const resendSuccessSchema = z.object({
	id: z.string(),
})

type EmailProvider = 'resend' | 'ses'
type EmailPayload = {
	from: string
	to: string
	bcc?: string[]
	subject: string
	html: string
	text: string
}
type SendEmailOptions = {
	/** Durable outbox owns retries; leave legacy provider behavior unchanged. */
	singleAttempt?: boolean
	/** Optional label for safe server logs only (never sent to providers). */
	logKind?: string
	/** Audit metadata — never changes delivery behavior. */
	dedupeKey?: string
	userId?: string
	organizationId?: string
	triggerSource?: string
	to: string
	bcc?: string[]
	subject: string
} & (
	| { html: string; text: string; react?: never }
	| { react: ReactElement; html?: never; text?: never }
)

export function getTransactionalEmailFrom() {
	return (
		process.env.SES_FROM_EMAIL ??
		process.env.RESEND_FROM_EMAIL ??
		'test@example.com'
	)
}

export async function sendEmail(options: SendEmailOptions) {
  const { isSimulatedDevPanelEmail } = await import(
    '~/dev-panel/simulated-user.server'
  )
  if (isSimulatedDevPanelEmail(options.to)) {
    try {
      const { prisma } = await import('./db.server.ts')
      const { normalizeEmail } = await import('./normalize-email')
      const simulated = await prisma.user.findFirst({
        where: { email: normalizeEmail(options.to) },
        select: { simulatedForClassId: true },
      })
      if (simulated?.simulatedForClassId) {
        return {
          status: 'error' as const,
          error: {
            name: 'SimulatedUserEmailBlocked',
            message: 'Simulated demo students do not receive email.',
            statusCode: 403,
          },
        }
      }
    } catch {
      // Fail open: a lookup error must not block mail to real recipients.
    }
  }

	const from = getTransactionalEmailFrom()
	const content =
		'react' in options && options.react
			? await renderReactEmail(options.react)
			: { html: options.html, text: options.text }

	const email: EmailPayload = {
		from,
		to: options.to,
		...(options.bcc?.length ? { bcc: options.bcc } : {}),
		subject: options.subject,
		html: content.html,
		text: content.text,
	}

  // Opt-in capture for isolated local authentication QA. Intercept at the
  // existing abstraction so invitation/approval helpers cannot send externally.
	const auditCtx: EmailAuditContext = {
		kind: options.logKind,
		dedupeKey: options.dedupeKey,
		userId: options.userId,
		organizationId: options.organizationId,
		triggerSource: options.triggerSource,
	}
	// Audit row is written before the send. The audit helpers never throw, and
	// a slow/hung audit DB write is bounded so it can never block delivery.
	const auditIdPromise = createTriggeredEmailLog(email, auditCtx)
	await withAuditTimeout(auditIdPromise, AUDIT_WRITE_TIMEOUT_MS)
	const recordResult = (result: { status: string; data?: unknown; error?: unknown }) =>
		withAuditTimeout(
			auditIdPromise.then((logId) =>
				markEmailLogProviderAccepted({ logId, result }),
			),
			AUDIT_WRITE_TIMEOUT_MS,
		)

  if (process.env.SIGNON_MAIL_CAPTURE_DIR) {
    const { captureLocalEmail } = await import('./local-email-capture.server');
    await captureLocalEmail(email);
    const captured = { status: 'success', data: { id: 'local-captured' } } as const;
    await recordResult(captured);
    return captured;
  }

	let result
	try {
		if (getEmailProvider() === 'ses') {
			result = await sendEmailWithSes(email, options.singleAttempt)
		} else {
			result = await sendEmailWithResend(email, { kind: options.logKind })
		}
	} catch (error) {
		// Unchanged behavior: the error still propagates to the caller.
		await recordResult({
			status: 'error',
			error: {
				message:
					error instanceof Error ? error.message : 'email_send_threw',
			},
		})
		throw error
	}

	await recordResult(result)
	return result
}

const AUDIT_WRITE_TIMEOUT_MS = 3000

async function withAuditTimeout<T>(
	promise: Promise<T>,
	ms: number,
): Promise<T | null> {
	let timer: ReturnType<typeof setTimeout> | undefined
	try {
		return await Promise.race([
			promise,
			new Promise<null>((resolve) => {
				timer = setTimeout(() => resolve(null), ms)
			}),
		])
	} catch {
		return null
	} finally {
		if (timer) clearTimeout(timer)
	}
}

function getEmailProvider(): EmailProvider {
	const provider = process.env.EMAIL_PROVIDER?.toLowerCase()

	if (provider === 'ses' || provider === 'aws-ses') {
		return 'ses'
	}

	return 'resend'
}

async function sendEmailWithResend(
	email: EmailPayload,
	logMeta?: { kind?: string },
) {
	if (shouldUsePreviewEmailCapture()) {
		// eslint-disable-next-line no-console
		console.info(
			'[preview-email-capture] accepted (not sent via Resend):',
			JSON.stringify(buildSafeEmailLogSummary(email, logMeta)),
		)
		return {
			status: 'success',
			data: { id: 'preview-captured' },
		} as const
	}

	// feel free to remove this condition once you've set up resend
	if (
		!(process.env.RESEND_API_KEY || process.env.RESEND_FROM_EMAIL) &&
		!process.env.MOCKS
	) {
		// eslint-disable-next-line no-console
		console.error(
			`RESEND_API_KEY or RESEND_FROM_EMAIL not set and we're not in mocks mode.`,
		)
		// eslint-disable-next-line no-console
		console.error(
			`To send emails, set the RESEND_API_KEY environment variable.`,
		)
		// eslint-disable-next-line no-console
		console.error(
			`Would have sent the following email:`,
			JSON.stringify(buildSafeEmailLogSummary(email, logMeta)),
		)
		if (canLogFullEmailBody()) {
			// eslint-disable-next-line no-console
			console.error('Full email payload (EMAIL_LOG_BODY=1):', JSON.stringify(email))
		}
		return {
			status: 'success',
			data: { id: 'mocked' },
		} as const
	}

	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		body: JSON.stringify(email),
		headers: {
			Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
			'Content-Type': 'application/json',
		},
	})
	const data = await response.json()
	const parsedData = resendSuccessSchema.safeParse(data)

	if (response.ok && parsedData.success) {
		return {
			status: 'success',
			data: parsedData,
		} as const
	} else {
		const parseResult = resendErrorSchema.safeParse(data)
		if (parseResult.success) {
			const safeError = safeEmailProviderErrorPayload(parseResult.data, email.to)
			// eslint-disable-next-line no-console
			console.error('email_delivery_failed', {
				...emailDeliveryDiagnostic(parseResult.data, email.to),
				...(logMeta?.kind ? { kind: logMeta.kind } : {}),
			})
			return {
				status: 'error',
				error: safeError,
			} as const
		} else {
			const raw = {
				name: 'UnknownError',
				message: 'Unknown Error',
				statusCode: 500,
				cause: data,
			}
			const safeError = safeEmailProviderErrorPayload(raw, email.to)
			// eslint-disable-next-line no-console
			console.error('email_delivery_failed', {
				...emailDeliveryDiagnostic(raw, email.to),
				...(logMeta?.kind ? { kind: logMeta.kind } : {}),
			})
			return {
				status: 'error',
				error: safeError,
			} as const
		}
	}
}

async function sendEmailWithSes(email: EmailPayload, singleAttempt = false) {
	try {
		const client = new SESv2Client({
			...(singleAttempt ? { maxAttempts: 1 } : {}),
			region:
				process.env.AWS_SES_REGION ?? process.env.AWS_REGION ?? 'us-east-1',
		})
		const configurationSet = process.env.SES_CONFIGURATION_SET?.trim()
		const response = await client.send(
			new SendEmailCommand({
				FromEmailAddress: email.from,
				...(configurationSet
					? { ConfigurationSetName: configurationSet }
					: {}),
				Destination: {
					ToAddresses: [email.to],
					...(email.bcc?.length ? { BccAddresses: email.bcc } : {}),
				},
				Content: {
					Simple: {
						Subject: { Data: email.subject },
						Body: {
							Html: { Data: email.html },
							Text: { Data: email.text },
						},
					},
				},
			}),
		)

		return {
			status: 'success',
			data: { id: response.MessageId ?? 'unknown' },
		} as const
	} catch (error) {
		const normalized = normalizeSesError(error, email.to)
		// eslint-disable-next-line no-console
		console.error(
			'email_delivery_failed',
			emailDeliveryDiagnostic(error, email.to),
		)
		return {
			status: 'error',
			error: normalized,
		} as const
	}
}

function normalizeSesError(
	error: unknown,
	recipient: string,
): { name: string; message: string; statusCode: number } {
	if (error instanceof Error) {
		return safeEmailProviderErrorPayload(
			{
				name: error.name || 'SESError',
				message: error.message || 'Unknown SES Error',
				statusCode: getAwsStatusCode(error),
			},
			recipient,
		)
	}

	return safeEmailProviderErrorPayload(
		{
			name: 'UnknownError',
			message: 'Unknown Error',
			statusCode: 500,
		},
		recipient,
	)
}

function getAwsStatusCode(error: Error) {
	const metadata = (error as { $metadata?: { httpStatusCode?: number } })
		.$metadata

	return metadata?.httpStatusCode ?? 500
}

async function renderReactEmail(react: ReactElement) {
	const [html, text] = await Promise.all([
		renderAsync(react),
		renderAsync(react, { plainText: true }),
	])
	return { html, text }
}
