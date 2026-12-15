import { CirclePlay } from 'lucide-react';
import { useEffect, useState } from 'react';
import { appSidebarIcons } from '~/components/app-sidebar-icons';
import { WELCOME_VIDEO_MENU_LABEL } from '~/domain/free-tier/welcome-video';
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
  onOpenWelcomeVideo,
}: {
  copied: boolean;
  onCopy: () => void;
  /** Free classroom teachers: replays Brian's welcome video. */
  onOpenWelcomeVideo?: () => void;
}) {
  return (
    <div data-testid="app-nav-need-help-menu">
      {onOpenWelcomeVideo ? (
        <div className="border-b p-1">
          <button
            type="button"
            onClick={onOpenWelcomeVideo}
            className={`${menuItemClass} gap-2 border-0 bg-transparent font-medium`}
            data-testid="app-nav-welcome-video"
          >
            <CirclePlay className="size-4 shrink-0 text-primary" aria-hidden />
            {WELCOME_VIDEO_MENU_LABEL}
          </button>
        </div>
      ) : null}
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

/**
 * Students see a different menu from teachers: no support email, no joke
 * about yelling out a window. They are pointed to their teacher, who can
 * contact us if a problem keeps happening.
 */
export function AppNavStudentHelpMenu() {
  return (
    <div data-testid="app-nav-student-help-menu" className="p-3">
      <p className="text-sm font-bold">Stuck?</p>
      <p className="text-sm text-muted-foreground">
        Ask your teacher first. They can fix most things faster than we can.
        If a problem keeps happening, they can contact us, and we&rsquo;ll get
        on it fast.
      </p>
    </div>
  );
}

export function AppNavNeedHelp({
  navExpanded,
  isStudent = false,
  onOpenWelcomeVideo,
}: {
  navExpanded: boolean;
  isStudent?: boolean;
  /** Teachers with the welcome video: adds "Welcome message from Brian Connell". */
  onOpenWelcomeVideo?: () => void;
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
        aria-label="Help"
        className="block w-full border-0 bg-transparent p-0 text-inherit"
      >
        <div
          data-testid="app-nav-need-help"
          className="app-nav-footer-action flex w-full items-center gap-2 text-left transition"
        >
          {appSidebarIcons.help}
          {navExpanded ? (
            <span className="min-w-0 flex-1 text-left">Help</span>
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
        <Tooltip text="Help" delayDuration={0}>
          {trigger}
        </Tooltip>
      )}
      <PopoverContent
        side="right"
        align="end"
        sideOffset={18}
        collisionPadding={8}
        className="w-72 p-0"
      >
        {isStudent ? (
          <AppNavStudentHelpMenu />
        ) : (
          <AppNavNeedHelpMenu
            copied={copied}
            onCopy={copyAddress}
            onOpenWelcomeVideo={
              onOpenWelcomeVideo
                ? () => {
                    setOpen(false);
                    onOpenWelcomeVideo();
                  }
                : undefined
            }
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

