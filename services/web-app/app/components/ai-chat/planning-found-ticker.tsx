/**
 * What Yawp! has found, one short sentence at a time, under the progress bar
 * while a lesson is written (Kevin, Dec 1: "little vanishing sentences of what
 * it's found while it's loading"). Each fades in, stays long enough to read,
 * and fades out for the next. Sentences that arrive faster than that wait their
 * turn; only the newest few are kept, so the ticker never falls far behind.
 */
import { useEffect, useRef, useState } from 'react';

/** How long a sentence stays, fade included. */
const SHOW_MS = 2_800;
const FADE_MS = 350;
/** Never more than this many waiting: the newest win. */
const MAX_WAITING = 3;

export function PlanningFoundTicker({ items }: { items: string[] }) {
  const [shown, setShown] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const seen = useRef(0);
  const waiting = useRef<string[]>([]);
  const busy = useRef(false);

  useEffect(() => {
    // New sentences since the last render join the queue.
    if (items.length > seen.current) {
      waiting.current.push(...items.slice(seen.current));
      seen.current = items.length;
      if (waiting.current.length > MAX_WAITING) waiting.current = waiting.current.slice(-MAX_WAITING);
    }
    if (busy.current) return;
    const next = () => {
      const text = waiting.current.shift();
      if (!text) {
        busy.current = false;
        return;
      }
      busy.current = true;
      setShown(text);
      setVisible(true);
      window.setTimeout(() => setVisible(false), SHOW_MS - FADE_MS);
      window.setTimeout(next, SHOW_MS);
    };
    next();
  }, [items]);

  if (!shown) return null;
  return (
    <p
      data-testid="planning-found"
      aria-live="polite"
      className="mt-2 max-w-sm text-sm italic text-muted-foreground transition-opacity ease-out"
      style={{ opacity: visible ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}
    >
      {shown}
    </p>
  );
}
