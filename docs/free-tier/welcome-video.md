# Free tier: Brian's welcome video

Brian recorded a short welcome for free classroom teachers (Dec 2, about
five minutes). It pops up once, the first time a teacher reaches the app,
and stays in the sidebar's **Help** menu as **Welcome message from Brian
Connell**, so they can watch it again whenever they like.

## Who sees it

Teachers whose organization plan is `FREE_CLASSROOM`, and teachers still
waiting for their administrator's approval (application `SENT` or
`MANUAL_REVIEW`), on the locked dashboard. The video tells them what to do
once they are approved, so it suits that moment. Never students, paid
schools, or the class-setup and administrator steps under `/app/free-tier`,
which have no sidebar.

Both flags must be on: `free_tier` and `free-tier-welcome-video`. The
welcome video flag defaults off everywhere, demo and PR previews included,
so that no other browser test meets the pop-up. Turn it on (everyone) in Yawp
Internal to release it.

During read-only impersonation it never pops up on its own and records
nothing; Help can still play it.

Teachers at paid schools get it too with the `school-teacher-tours` flag;
see "School teachers (main site)" in guided-tours.md for who gets the pop-up.

## Playback

The pop-up opens with Brian's poster frame and a large **Play** button, and
the video waits for the teacher. Browsers block video with sound from
starting on its own (Chrome, Safari and Firefox allow it only muted, or after
the person has interacted with the site), so autoplay would work for some
teachers and not others. A muted autoplay would show Brian talking with no
sound, and a voice that starts by itself on a classroom projector is a
surprise. Once Play is pressed, the player's own controls appear.

The pop-up is a modest window in the middle of the screen (about 576px wide
on a laptop), not a near-full-screen takeover. A **Full screen** button next
to Close plays it full screen for a teacher who wants it bigger, and the
player's own controls offer full screen too.

## Only once, and never on top of a tour

When the pop-up opens on its own, the page posts to
`POST /api/free-tier/welcome-video`, which stores a `UserTour` row with
`tourId = 'welcome-video'`. That row is not a page tour: it is left out of
`TOUR_IDS`, so tour lists never read it, and **Restart all tours** keeps it.
No migration was needed. The row is stored as soon as the video opens, so
closing the tab or navigating away still counts as having seen it.

Page tours (`guided-tours` flag) wait while the pop-up that opened on its own
is up. The dashboard tour's welcome card shows after the teacher closes the
video. Opening the video later from Help does not touch the tours.

The locked-preview gate lets only that exact POST through for a waiting
teacher, like the tour POST.

## Files

- Video and poster: `services/web-app/public/welcome-video/` (served like
  Brian's course tutorials). The MP4 was compressed from his 33 MB upload to
  about 14 MB (720p H.264, mono AAC, fast start). To replace it, overwrite
  `brian-connell-welcome.mp4` and `.jpg`, and update `minutes` in
  `app/domain/free-tier/welcome-video.ts` if the length changes.
- Who sees it and the seen row: `app/domain/free-tier/welcome-video.server.ts`.
- Pop-up: `app/components/free-tier/welcome-video-dialog.tsx`.
- Help menu item: `app/components/app-nav-need-help.tsx`.
- Wiring: `app/routes/app/route.tsx` (loader `welcomeVideo`, the pop-up, and
  holding tours until it closes).

Captions are burned into the video itself (Brian's final cut, Dec 4, with
the Yawp! logo in the corner), so the player has no `<track>`: a second set
of captions would show on top of the first. The corrected `.srt` lives in
the project files if a caption track is ever wanted instead.

## Tests

- `welcome-video.server.test.ts`, `api.free-tier.welcome-video/route.test.ts`,
  `app-nav-need-help.test.tsx`, `locked-preview.test.ts`.
- `e2e/tests/free-tier.welcome-video.spec.ts`: opens once and paused,
  replays from Help, comes before the dashboard tour, fits a phone, and is
  absent with the flag off. Set `WELCOME_VIDEO_SHOTS=<dir>` to save
  screenshots. `seed-e2e` marks the video seen for the free teacher, so other
  specs never meet it.
