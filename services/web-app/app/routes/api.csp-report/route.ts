const MAX_REPORT_BYTES = 16_384;

function redactUrl(value: unknown) {
  if (typeof value !== 'string' || !value) return value ?? null;
  try {
    const url = new URL(value);
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return value.split('?')[0] ?? value;
  }
}

function summarizeReport(payload: unknown) {
  const report =
    payload && typeof payload === 'object' && 'csp-report' in payload
      ? (payload as { 'csp-report': Record<string, unknown> })['csp-report']
      : payload && typeof payload === 'object'
        ? (payload as Record<string, unknown>)
        : {};

  return {
    documentUri: redactUrl(report['document-uri'] ?? report.documentURL),
    violatedDirective:
      report['violated-directive'] ?? report.effectiveDirective ?? null,
    blockedUri: redactUrl(report['blocked-uri'] ?? report.blockedURL),
    disposition: report.disposition ?? 'report',
  };
}

export async function loader() {
  return new Response('Method Not Allowed', { status: 405 });
}

export async function action({ request }: { request: Request }) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > MAX_REPORT_BYTES) {
    return new Response('Payload Too Large', { status: 413 });
  }

  const body = await request.text();
  if (body.length > MAX_REPORT_BYTES) {
    return new Response('Payload Too Large', { status: 413 });
  }

  try {
    const payload = body ? JSON.parse(body) : {};
    console.info('csp_report', summarizeReport(payload));
  } catch {
    console.info('csp_report', { parseError: true, bytes: body.length });
  }

  return new Response(null, { status: 204 });
}
