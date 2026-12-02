/**
 * Brian's welcome video for free classroom teachers (Dec 2). It opens on its
 * own once, the first time a teacher reaches the app, and stays in the Help
 * menu as "Welcome message from Brian Connell" for whenever they want it
 * again. See docs/free-tier/welcome-video.md.
 *
 * Shared by the server and the browser, so nothing here may import server
 * code.
 */

/**
 * The video is served from public/welcome-video, like Brian's course
 * tutorials. It was compressed from his 33 MB recording (720p, mono audio).
 * To update it, replace the .mp4, .jpg and .vtt and keep their names.
 */
export const WELCOME_VIDEO = {
  src: '/welcome-video/brian-connell-welcome.mp4',
  poster: '/welcome-video/brian-connell-welcome.jpg',
  /** Loom's captions, corrected by hand (Yawp!, cold write, pasted). */
  captions: '/welcome-video/brian-connell-welcome.vtt',
  width: 1280,
  height: 720,
  /** How long it runs, to the minute. */
  minutes: 5,
} as const;

/** The Help menu item that replays it. */
export const WELCOME_VIDEO_MENU_LABEL = 'Welcome message from Brian Connell';

/** Not "Welcome to Yawp!": the dashboard tour's card that follows says that. */
export const WELCOME_VIDEO_TITLE = 'A welcome from Brian';

/**
 * The row in `UserTour` that records that the video has opened on its own for
 * a teacher. It is not a page tour: it is left out of `TOUR_IDS`, so tour
 * lists never see it, and Restart all tours keeps it.
 */
export const WELCOME_VIDEO_SEEN_ROW_ID = 'welcome-video';

/**
 * Free classroom teachers only, including a teacher still waiting for their
 * administrator's approval: the video tells them what to do once approved.
 */
export function welcomeVideoAvailable({
  freeTierEnabled,
  flagEnabled,
  role,
  plan,
  waitingForApproval,
}: {
  freeTierEnabled: boolean;
  flagEnabled: boolean;
  role: string | null | undefined;
  plan: string | null | undefined;
  waitingForApproval: boolean;
}) {
  if (!freeTierEnabled || !flagEnabled) return false;
  if (waitingForApproval) return true;
  return role === 'TEACHER' && plan === 'FREE_CLASSROOM';
}
