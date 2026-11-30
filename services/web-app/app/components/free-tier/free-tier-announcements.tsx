import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FileText, Heart } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { cn } from '~/utils/misc';
import {
  EmailOptionsMenu,
  type EmailDraft,
} from '~/components/free-tier/email-options-menu';

export const FREE_CLASSROOM_SIGNUP_URL = 'https://yawp.school/free';

export const REFER_COLLEAGUE_EMAIL: EmailDraft = {
  subject: 'Try Yawp! with your students',
  body: `I've been using Yawp! with my students and thought you'd like it too. You can start your own free classroom here: ${FREE_CLASSROOM_SIGNUP_URL}`,
};

/**
 * One entry in the dashboard announcements tile. To add a new announcement
 * or nudge for teachers, add an entry to `freeTierAnnouncementItems` (or pass
 * your own list): an icon, a short bold title, one or two sentences, and one
 * small secondary button.
 */
export type FreeTierAnnouncementItem = {
  id: string;
  icon: ReactNode;
  title: string;
  body: ReactNode;
  action: ReactNode;
};

const announcementIcon = (Icon: typeof Heart) => (
  <Icon size={16} className="text-foreground/80" aria-hidden />
);

/** Default announcements, in display order. */
export function freeTierAnnouncementItems(): FreeTierAnnouncementItem[] {
  return [
    {
      id: 'refer-colleague',
      icon: announcementIcon(Heart),
      title: 'Refer a colleague',
      body: 'Loving what Yawp! is doing for your students? Tell a colleague. They can start their own free classroom.',
      action: (
        <EmailOptionsMenu
          heading="Refer a colleague"
          description="Send a colleague a note with the link to start their own free classroom."
          draft={REFER_COLLEAGUE_EMAIL}
          copyText={FREE_CLASSROOM_SIGNUP_URL}
          copyLabel="Copy sign-up link"
          testId="free-tier-refer-colleague-menu"
          trigger={
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="mt-3"
            >
              Tell a colleague
            </Button>
          }
        />
      ),
    },
    {
      id: 'advocate-pack',
      icon: announcementIcon(FileText),
      title: 'Advocate Pack',
      body: 'Want Yawp! for all of your classes or your whole department? Take the Advocate Pack to your administrator.',
      action: (
        <Button
          asChild
          size="sm"
          variant="secondary"
          className="mt-3"
        >
          <Link to="/app/advocate-pack">Get the Advocate Pack</Link>
        </Button>
      ),
    },
  ];
}

/**
 * Small announcements tile for approved free-tier teachers: the standing
 * place for teacher announcements and nudges. It takes the slot beside the
 * first class card that the Getting started checklist used, once the
 * checklist is done. Each item is its own section, divided by a rule.
 * Referring a colleague and the Advocate Pack are separate items: one invites
 * another teacher, the other is for a teacher's administrator.
 */
export function FreeTierAnnouncements({
  onlyClass = false,
  items = freeTierAnnouncementItems(),
}: {
  /**
   * With a single class the rest of the row is empty, so on wide screens the
   * tile sits further right (roughly over the third assignment tile). With
   * more classes it stays in its grid cell so it never covers a class card.
   * Either way it matches the class card's height.
   */
  onlyClass?: boolean;
  items?: FreeTierAnnouncementItem[];
} = {}) {
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Announcements"
      className={cn(
        // Same height as the class card beside it (the grid cell stretches);
        // items spread to fill it.
        'flex h-full flex-col justify-between gap-3 rounded-xl border bg-popover p-4 shadow-sm',
        // With one class the row has room, so the tile can be wider than its
        // cell to keep the copy from pushing it taller than the class card.
        onlyClass &&
          'lg:relative lg:left-6 lg:w-[380px] xl:left-[156px]'
      )}
      data-testid="free-tier-announcements"
    >
      {items.map((item, index) => (
        <div
          key={item.id}
          className={cn(index > 0 && 'border-t pt-3')}
          data-testid={`free-tier-announcement-${item.id}`}
        >
          <p className="flex items-center gap-2 text-[15px] font-bold">
            {item.icon}
            {item.title}
          </p>
          <p className="mt-1.5 text-sm leading-snug text-muted-foreground">
            {item.body}
          </p>
          {item.action}
        </div>
      ))}
    </section>
  );
}
