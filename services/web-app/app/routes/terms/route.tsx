import type { MetaFunction } from 'react-router';
import type { ReactNode } from 'react';
import { formatTermsUpdatedLabel } from '~/domain/terms/terms-version';
import { PublicLegalPage, PublicLegalSection } from './PublicLegalPage';

export const meta: MetaFunction = () => [
  { title: 'Terms of Service | Yawp! Writing Program' },
  {
    name: 'description',
    content:
      'Terms of Service for Yawp!, a classroom writing platform used by teachers and students.',
  },
  { property: 'og:title', content: 'Terms of Service | Yawp! Writing Program' },
  {
    property: 'og:description',
    content:
      'Terms of Service for Yawp!, a classroom writing platform used by teachers and students.',
  },
  { property: 'og:type', content: 'website' },
];

function List(props: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-6">{props.children}</ul>;
}

export default function TermsRoute() {
  return (
    <PublicLegalPage
      title="Terms of Service"
      eyebrow="Terms"
      updated={formatTermsUpdatedLabel()}
    >
      <p className="text-lg leading-8 text-muted-foreground">
        These Terms of Service describe the basic rules for using Yawp!, a
        classroom writing platform operated by The Connell School of Writing. By
        using Yawp!, you agree to use the product responsibly and only as
        permitted by your role, organization, and applicable law.
      </p>

      <PublicLegalSection title="Use of Yawp!">
        <List>
          <li>
            Teachers and authorized staff may create classes, assignments, and
            feedback workflows.
          </li>
          <li>
            Students may use Yawp! for assigned classroom writing and related
            learning activities.
          </li>
          <li>
            Users must provide accurate account information and keep login
            credentials private.
          </li>
          <li>
            Users may not attempt to access accounts, classes, documents, or
            systems they are not authorized to use.
          </li>
        </List>
      </PublicLegalSection>

      <PublicLegalSection title="Classroom Content">
        <p>
          Teachers, students, and organizations are responsible for the content
          they enter into Yawp!, including prompts, drafts, submissions,
          comments, and classroom materials. Yawp! may process that content to
          provide product features, support, and troubleshooting.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Ownership of Yawp!">
        <p>
          Yawp!, including its software, Tutor prompts and responses, lessons,
          rubrics, assignment designs, character art, and written content, is
          owned by The Connell School of Writing, LLC and protected by
          copyright and trademark law. Using Yawp! gives you a limited license
          to use it for classroom instruction. It does not transfer any
          ownership. Teachers and students keep ownership of the writing and
          classroom materials they create.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Prohibited Uses">
        <p>You may not:</p>
        <List>
          <li>
            copy, reproduce, or republish Yawp! content except for your own
            classroom use;
          </li>
          <li>
            scrape, crawl, or use automated tools to collect data from Yawp!;
          </li>
          <li>
            reverse engineer the software or try to extract the Tutor&apos;s
            instructions;
          </li>
          <li>
            use Yawp! content, Tutor conversations, or outputs to build, train,
            or improve any competing product or AI model; or
          </li>
          <li>use Yawp! on behalf of a competing business.</li>
        </List>
      </PublicLegalSection>

      <PublicLegalSection title="Automated Feedback Features">
        <p>
          Yawp! includes automated feedback and drafting-support features.
          These features are intended to support writing instruction, not
          replace teacher judgment or student authorship. Teachers and students
          should review automated feedback for accuracy, appropriateness, and
          fit with classroom expectations.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Free Classroom Access">
        <p>
          Free classroom access depends on availability, eligibility, approval,
          event-link controls, seat counts, and usage limits. Joining the
          waitlist does not activate a classroom. Some event links allow
          applicants to proceed to the approval flow. The signup confirmation
          explains the next step for the link used.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Service Availability">
        <p>
          Yawp! is provided as a hosted software product. The product may change
          over time, and access may occasionally be interrupted for maintenance,
          security, operational issues, or factors outside Yawp!'s control.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Suspension and Termination">
        <p>
          We may suspend or end access for any violation of these Terms.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Remedies">
        <p>
          Because a breach of these restrictions could cause harm that money
          can&apos;t fully repair, we may seek an injunction in addition to any
          other remedy.
        </p>
      </PublicLegalSection>

      <PublicLegalSection title="Contact">
        <p>
          Questions about these Terms can be sent to <a className="underline underline-offset-4" href="mailto:support@yawp.school">support@yawp.school</a>.
          These Terms may be updated as Yawp! changes, and the updated date
          above will reflect the current version.
        </p>
      </PublicLegalSection>
    </PublicLegalPage>
  );
}
