/**
 * A cold write (Kevin, Dec 9): an in-class essay students write on their own,
 * start to finish, with no help. In Yawp! that means the tutor is off, and the
 * tutor cannot be switched after an assignment is made, so the lesson's
 * Create button has to start it off. Behind `lesson_planner_cold_write`.
 *
 * A step is a cold write when its heading says so up front: "Cold write",
 * "In-class essay", "Timed essay", "On-demand essay", "Baseline essay". A step
 * that only mentions one ("Set up the cold write", "Prep for Friday's cold
 * write") is not, so its warm-up keeps the tutor.
 */
import { TUTOR_OFF, TUTOR_PARAM } from '~/domain/free-tier/new-assignment-page-url';

const COLD_WRITE_HEADING =
  /^\s*(?:the\s+)?(?:cold[- ]?writ(?:e|es|ing)|in[- ]class (?:essay|write|writing)|timed (?:essay|write|writing)|on[- ]demand (?:essay|write|writing)|baseline (?:essay|write|writing))\b/i;

export function isColdWriteStep(title: string): boolean {
  return COLD_WRITE_HEADING.test(title);
}

/** The same link, asking for the tutor to start off. */
export function withTutorOff(href: string): string {
  const url = new URL(href, 'http://local');
  url.searchParams.set(TUTOR_PARAM, TUTOR_OFF);
  return `${url.pathname}?${url.searchParams}`;
}
