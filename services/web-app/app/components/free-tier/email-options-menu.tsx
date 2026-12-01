import { useEffect, useState, type ReactNode } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';

/**
 * A bare mailto: link does nothing in a browser with no mail app set up
 * (common for teachers who use Gmail on the web). Every "email us" or
 * "email a colleague" action offers Gmail's compose window, the mail app,
 * and a copy button instead, the same way the sidebar's Need help menu does.
 */
export type EmailDraft = {
  to?: string;
  subject: string;
  body?: string;
};

export function gmailComposeHref({ to, subject, body }: EmailDraft): string {
  const params = new URLSearchParams({ view: 'cm', fs: '1' });
  if (to) params.set('to', to);
  params.set('su', subject);
  if (body) params.set('body', body);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function mailtoHref({ to, subject, body }: EmailDraft): string {
  const query = [`subject=${encodeURIComponent(subject)}`];
  if (body) query.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${to ?? ''}?${query.join('&')}`;
}

const menuItemClass =
  'flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-inherit no-underline hover:bg-foreground/5';

export function EmailOptionsMenuContent({
  heading,
  description,
  draft,
  copyText,
  copyLabel,
  copied,
  onCopy,
  testId,
}: {
  heading: string;
  description: ReactNode;
  draft: EmailDraft;
  copyText: string;
  copyLabel: string;
  copied: boolean;
  onCopy: () => void;
  testId?: string;
}) {
  return (
    <div data-testid={testId} data-copy-text={copyText}>
      <div className="border-b p-3">
        <p className="text-sm font-bold">{heading}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="p-1">
        <a
          href={gmailComposeHref(draft)}
          target="_blank"
          rel="noreferrer"
          className={menuItemClass}
        >
          Write in Gmail
        </a>
        <a href={mailtoHref(draft)} className={menuItemClass}>
          Open my email app
        </a>
        <button
          type="button"
          onClick={onCopy}
          className={`${menuItemClass} border-0 bg-transparent`}
        >
          {copied ? 'Copied!' : copyLabel}
        </button>
      </div>
    </div>
  );
}

export function EmailOptionsMenu({
  trigger,
  heading,
  description,
  draft,
  copyText,
  copyLabel,
  testId,
}: {
  trigger: ReactNode;
  heading: string;
  description: ReactNode;
  draft: EmailDraft;
  copyText: string;
  copyLabel: string;
  testId?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
    } catch {
      window.prompt('Copy this:', copyText);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-72 p-0">
        <EmailOptionsMenuContent
          heading={heading}
          description={description}
          draft={draft}
          copyText={copyText}
          copyLabel={copyLabel}
          copied={copied}
          onCopy={copy}
          testId={testId}
        />
      </PopoverContent>
    </Popover>
  );
}
