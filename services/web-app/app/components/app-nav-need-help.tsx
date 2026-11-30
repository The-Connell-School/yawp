import { useEffect, useState, type FormEvent } from 'react';
import { appSidebarIcons } from '~/components/app-sidebar-icons';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import { Tooltip } from '~/components/ui/tooltip';

export const APP_NAV_SUPPORT_EMAIL = 'support@yawp.school';
export const APP_NAV_NEED_HELP_MAILTO = `mailto:${APP_NAV_SUPPORT_EMAIL}`;
/**
 * A bare mailto: link does nothing in a browser with no mail app set up
 * (common for teachers who use Gmail on the web), so the menu also offers
 * Gmail's compose window and a copy button.
 */
export const APP_NAV_NEED_HELP_GMAIL = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
  APP_NAV_SUPPORT_EMAIL
)}&su=${encodeURIComponent('Yawp! help')}`;

const menuItemClass =
  'flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-inherit no-underline hover:bg-foreground/5';

export async function copySupportEmail(): Promise<'copied' | 'prompt'> {
  try {
    await navigator.clipboard.writeText(APP_NAV_SUPPORT_EMAIL);
    return 'copied';
  } catch {
    window.prompt('Copy our support email:', APP_NAV_SUPPORT_EMAIL);
    return 'prompt';
  }
}

export function AppNavNeedHelpMenu({
  copied,
  onCopy,
}: {
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div data-testid="app-nav-need-help-menu">
      <div className="border-b p-3">
        <p className="text-sm font-bold">Need help?</p>
        <p className="text-sm text-muted-foreground">
          Yell &ldquo;YAWP!&rdquo; out the nearest window three times, and
          we&rsquo;ll come running. (We kid. Email{' '}
          <span className="font-medium text-foreground">
            {APP_NAV_SUPPORT_EMAIL}
          </span>
          , and we&rsquo;ll be with you quickly.)
        </p>
      </div>
      <div className="p-1">
        <a
          href={APP_NAV_NEED_HELP_GMAIL}
          target="_blank"
          rel="noreferrer"
          className={menuItemClass}
          data-testid="app-nav-need-help-gmail"
        >
          Write in Gmail
        </a>
        <a
          href={APP_NAV_NEED_HELP_MAILTO}
          className={menuItemClass}
          data-testid="app-nav-need-help-mailto"
        >
          Open my email app
        </a>
        <button
          type="button"
          onClick={onCopy}
          className={`${menuItemClass} border-0 bg-transparent`}
          data-testid="app-nav-need-help-copy"
        >
          {copied ? 'Copied!' : 'Copy email address'}
        </button>
      </div>
    </div>
  );
}

export const STUDENT_PROBLEM_REPORT_ENDPOINT = '/api/student-problem-report';
export const STUDENT_PROBLEM_REPORT_MAX = 2000;

type StudentHelpView = 'menu' | 'form' | 'sent';

export async function sendStudentProblemReport(
  note: string,
  url: string
): Promise<boolean> {
  try {
    const res = await fetch(STUDENT_PROBLEM_REPORT_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ note, url }).toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Students see a different menu from teachers: no support email, no joke
 * about yelling out a window. They are pointed to their teacher first, and
 * can report a bug through the app without typing an email address.
 */
export function AppNavStudentHelpMenu({
  initialView = 'menu',
  initialError = false,
  initialNote = '',
  send = sendStudentProblemReport,
}: {
  initialView?: StudentHelpView;
  initialError?: boolean;
  initialNote?: string;
  send?: (note: string, url: string) => Promise<boolean>;
}) {
  const [view, setView] = useState<StudentHelpView>(initialView);
  const [note, setNote] = useState(initialNote);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(initialError);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!note.trim() || sending) return;
    setSending(true);
    setFailed(false);
    const ok = await send(
      note.trim(),
      window.location.pathname + window.location.search
    );
    setSending(false);
    if (ok) {
      setNote('');
      setView('sent');
    } else {
      setFailed(true);
    }
  };

  if (view === 'sent') {
    return (
      <div data-testid="app-nav-student-help-sent" className="p-3">
        <p className="text-sm font-bold">Thanks, we got it.</p>
        <p className="text-sm text-muted-foreground">
          If this is keeping you from finishing your work, tell your teacher
          too.
        </p>
      </div>
    );
  }

  if (view === 'form') {
    return (
      <form
        data-testid="app-nav-student-help-form"
        onSubmit={submit}
        className="flex flex-col gap-2 p-3"
      >
        <p className="text-sm font-bold">Report a problem</p>
        <p className="text-sm text-muted-foreground">
          Tell us what went wrong. We can already see your name and the page
          you&rsquo;re on, so you don&rsquo;t need to type those.
        </p>
        <label
          htmlFor="app-nav-student-help-note"
          className="text-sm font-medium"
        >
          What happened?
        </label>
        <Textarea
          id="app-nav-student-help-note"
          data-testid="app-nav-student-help-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={STUDENT_PROBLEM_REPORT_MAX}
          rows={4}
          placeholder="I clicked Submit and nothing happened."
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          Please don&rsquo;t type your password or personal info, like your
          phone number or address.
        </p>
        {failed ? (
          <p
            role="alert"
            data-testid="app-nav-student-help-error"
            className="text-sm text-destructive"
          >
            That didn&rsquo;t go through. Try again, or tell your teacher.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button
            type="submit"
            size="sm"
            loading={sending}
            disabled={!note.trim()}
            data-testid="app-nav-student-help-send"
          >
            Send report
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setFailed(false);
              setView('menu');
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div data-testid="app-nav-student-help-menu">
      <div className="border-b p-3">
        <p className="text-sm font-bold">Stuck?</p>
        <p className="text-sm text-muted-foreground">
          Ask your teacher first. They know your class and your assignments,
          and they can fix most things faster than we can.
        </p>
      </div>
      <div className="p-1">
        <button
          type="button"
          onClick={() => setView('form')}
          className={`${menuItemClass} border-0 bg-transparent`}
          data-testid="app-nav-student-help-report"
        >
          Report a problem
        </button>
      </div>
    </div>
  );
}

export function AppNavNeedHelp({
  navExpanded,
  isStudent = false,
}: {
  navExpanded: boolean;
  isStudent?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copyAddress = async () => {
    const result = await copySupportEmail();
    if (result === 'copied') setCopied(true);
  };

  const trigger = (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label="Need help?"
        className="block w-full border-0 bg-transparent p-0 text-inherit"
      >
        <div
          data-testid="app-nav-need-help"
          className="app-nav-footer-action flex w-full items-center gap-2 text-left transition"
        >
          {appSidebarIcons.help}
          {navExpanded ? (
            <span className="min-w-0 flex-1 text-left">Need help?</span>
          ) : null}
        </div>
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {navExpanded ? (
        trigger
      ) : (
        <Tooltip text="Need help?" delayDuration={0}>
          {trigger}
        </Tooltip>
      )}
      <PopoverContent
        side="right"
        align="end"
        collisionPadding={8}
        className={`m-1 p-0 ${isStudent ? 'w-80' : 'w-72'}`}
      >
        {isStudent ? (
          // Remounts on each open, so it always starts at the menu.
          open ? <AppNavStudentHelpMenu /> : null
        ) : (
          <AppNavNeedHelpMenu copied={copied} onCopy={copyAddress} />
        )}
      </PopoverContent>
    </Popover>
  );
}

