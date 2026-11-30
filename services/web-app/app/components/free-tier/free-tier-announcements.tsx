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
 * Small announcements tile for approved free-tier teachers. It takes the slot
 * beside the first class card that the Getting started checklist used, once
 * the checklist is done. Referring a colleague and the Advocate Pack are two
 * separate actions: one invites another teacher, the other is for a teacher's
 * administrator.
 */
export function FreeTierAnnouncements({
  onlyClass = false,
}: {
  /**
   * With a single class the rest of the row is empty, so on wide screens the
   * tile sits further right (roughly over the third assignment tile). With
   * more classes it stays in its grid cell so it never covers a class card.
   */
  onlyClass?: boolean;
} = {}) {
  return (
    <section
      aria-label="For you"
      className={cn(
        'flex flex-col gap-4 rounded-xl border bg-popover p-[18px] shadow-sm',
        onlyClass && 'lg:relative lg:left-6 xl:left-[156px]'
      )}
      data-testid="free-tier-announcements"
    >
      <div data-testid="free-tier-refer-colleague">
        <p className="flex items-center gap-2 text-[15px] font-bold">
          <Heart size={16} className="text-foreground/80" aria-hidden />
          Refer a colleague
        </p>
        <p className="mt-1.5 text-sm leading-snug text-muted-foreground">
          Loving what Yawp! is doing for your students? Tell a colleague. They
          can start their own free classroom.
        </p>
        <EmailOptionsMenu
          heading="Refer a colleague"
          description="Send a colleague a note with the link to start their own free classroom."
          draft={REFER_COLLEAGUE_EMAIL}
          copyText={FREE_CLASSROOM_SIGNUP_URL}
          copyLabel="Copy sign-up link"
          testId="free-tier-refer-colleague-menu"
          trigger={
            <Button type="button" size="sm" variant="secondary" className="mt-3">
              Tell a colleague
            </Button>
          }
        />
      </div>
      <div className="border-t pt-4" data-testid="free-tier-advocate-pack">
        <p className="flex items-center gap-2 text-[15px] font-bold">
          <FileText size={16} className="text-foreground/80" aria-hidden />
          Advocate Pack
        </p>
        <p className="mt-1.5 text-sm leading-snug text-muted-foreground">
          Want Yawp! for your whole school? Take the Advocate Pack to your
          administrator.
        </p>
        <Button asChild size="sm" variant="secondary" className="mt-3">
          <Link to="/app/advocate-pack">Get the Advocate Pack</Link>
        </Button>
      </div>
    </section>
  );
}
