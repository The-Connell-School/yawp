import { Link } from 'react-router';
import { X } from 'lucide-react';
import { EmailOptionsMenu } from '~/components/free-tier/email-options-menu';

export const ADVOCATE_PACK_CONTACT_EMAIL = 'hello@yawp.school';

/**
 * The dashboard's "Get the Advocate Pack" button opens this page. It has to
 * be closable: teachers treated it as a popup and had no way back except the
 * browser. Referring a colleague is a separate action on the dashboard.
 */
export function AdvocatePackPage() {
  return (
    <section className="relative h-full overflow-auto bg-background p-5 sm:p-12">
      <Link
        to="/app"
        aria-label="Close"
        className="absolute right-4 top-4 inline-flex size-9 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-5" aria-hidden />
      </Link>
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <h1 className="text-3xl font-bold">Advocate Pack</h1>
          <p className="mt-3 text-lg">Take this to your administrator</p>
        </header>
        <div className="rounded-xl border bg-popover p-6">
          <h2 className="text-xl font-semibold">Your one-page PDF</h2>
          <p className="mt-3 text-muted-foreground">
            The Advocate Pack PDF is coming soon.
          </p>
          <EmailOptionsMenu
            heading="Talk to us"
            description={
              <>
                Email{' '}
                <span className="font-medium text-foreground">
                  {ADVOCATE_PACK_CONTACT_EMAIL}
                </span>{' '}
                and we&rsquo;ll get back to you quickly.
              </>
            }
            draft={{
              to: ADVOCATE_PACK_CONTACT_EMAIL,
              subject: 'More access to Yawp!',
            }}
            copyText={ADVOCATE_PACK_CONTACT_EMAIL}
            copyLabel="Copy email address"
            testId="advocate-pack-talk-to-us-menu"
            trigger={
              <button
                type="button"
                className="mt-4 inline-block border-0 bg-transparent p-0 text-link underline"
              >
                Need more? Talk to us
              </button>
            }
          />
        </div>
      </div>
    </section>
  );
}
