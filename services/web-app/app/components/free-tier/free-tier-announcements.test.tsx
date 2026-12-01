import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { FreeTierAnnouncements } from './free-tier-announcements';
import { Bell } from 'lucide-react';
import {
  EmailOptionsMenuContent,
  gmailComposeHref,
  mailtoHref,
} from './email-options-menu';

test('announcements tile keeps refer-a-colleague and the Advocate Pack separate', () => {
  const html = renderToStaticMarkup(
    <StaticRouter location="/app">
      <FreeTierAnnouncements />
    </StaticRouter>
  );
  expect(html).toContain('data-testid="free-tier-announcements"');
  expect(html).toContain('Tell a colleague');
  expect(html).toMatch(/<button[^>]*>Tell a colleague<\/button>/);
  expect(html).toContain('href="/app/advocate-pack"');
  expect(html).toContain('Get the Advocate Pack');
  expect(html).not.toContain('Share with a colleague');
});

test('email helpers build Gmail compose and mailto links', () => {
  const draft = { to: 'hello@yawp.school', subject: 'More access to Yawp!' };
  expect(gmailComposeHref(draft)).toBe(
    'https://mail.google.com/mail/?view=cm&fs=1&to=hello%40yawp.school&su=More+access+to+Yawp%21'
  );
  expect(mailtoHref(draft)).toBe(
    'mailto:hello@yawp.school?subject=More%20access%20to%20Yawp!'
  );
  expect(mailtoHref({ subject: 'Hi', body: 'a b' })).toBe(
    'mailto:?subject=Hi&body=a%20b'
  );
});

test('email options menu offers Gmail, the mail app, and copy', () => {
  const html = renderToStaticMarkup(
    <EmailOptionsMenuContent
      heading="Talk to us"
      description="Email us"
      draft={{ to: 'hello@yawp.school', subject: 'Hi' }}
      copyText="hello@yawp.school"
      copyLabel="Copy email address"
      copied={false}
      onCopy={() => {}}
    />
  );
  expect(html).toContain('Write in Gmail');
  expect(html).toContain('Open my email app');
  expect(html).toContain('Copy email address');
});

test('announcements tile takes any list of items, divided by rules, and hides when empty', () => {
  const html = renderToStaticMarkup(
    <FreeTierAnnouncements
      items={[
        {
          id: 'one',
          icon: <Bell size={16} aria-hidden />,
          title: 'New this week',
          body: 'Exit Ticket now grades on quality.',
          action: <a href="/app/assignments">Try it</a>,
        },
        {
          id: 'two',
          icon: <Bell size={16} aria-hidden />,
          title: 'Second note',
          body: 'More news.',
          action: null,
        },
      ]}
    />
  );
  expect(html).toContain('data-testid="free-tier-announcement-one"');
  expect(html).toContain('New this week');
  expect(html).toContain('class="border-t pt-3" data-testid="free-tier-announcement-two"');
  expect(html).not.toContain('Refer a colleague');
  expect(renderToStaticMarkup(<FreeTierAnnouncements items={[]} />)).toBe('');
});
