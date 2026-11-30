import { Link } from 'react-router';
import { X } from 'lucide-react';
import { FULL_ACCESS_CONTACT } from '~/components/free-account-usage';

/**
 * "Share with a colleague" opens this page. It has to be closable: teachers
 * treated it as a popup and had no way back except the browser.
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
          <p className="mt-4">Unlimited with a site license</p>
          <a
            className="mt-4 inline-block text-link underline"
            href={FULL_ACCESS_CONTACT}
          >
            Need more? Talk to us
          </a>
        </div>
        <div className="rounded-xl border bg-popover p-6">
          <h2 className="text-xl font-semibold">Refer a colleague</h2>
          <p className="mt-3 text-muted-foreground">
            Referrals are coming soon.
          </p>
        </div>
      </div>
    </section>
  );
}
