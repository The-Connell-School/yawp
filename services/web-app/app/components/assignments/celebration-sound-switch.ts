import { useRouteLoaderData } from 'react-router';

/**
 * The assignment builders' "Celebration sound" switch (Brian, Dec 14): when a
 * student submits, the Yawp! celebration always plays, and this decides
 * whether Brian's "Yaaawp!" plays with it. Shown where students get the
 * celebration (free tier, or a school with yawp-on-student-submit on).
 */
export const CELEBRATION_SOUND_LABEL = 'Celebration sound';
export const CELEBRATION_SOUND_DESCRIPTION =
  'When a student submits, the Yawp! celebration plays. Leave this on for the "Yaaawp!" sound too, or turn it off for a quiet room. The confetti plays either way.';

/** True when the app shell says this teacher's builders show the switch. */
export function useCelebrationSoundSwitchShown() {
  return Boolean(
    useRouteLoaderData<{ celebrationSoundSwitch?: boolean }>('routes/app')
      ?.celebrationSoundSwitch
  );
}
