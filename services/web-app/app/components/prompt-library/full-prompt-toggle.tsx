import { useId, useState } from 'react';

/**
 * "Show full prompt" on a library card (Brian, Dec 11, 2026): the exact text
 * students get, so a teacher can read it before choosing.
 */
export function FullPromptToggle({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        className="w-fit text-xs font-medium text-link hover:text-link-hover hover:underline"
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        {open ? 'Hide full prompt' : 'Show full prompt'}
      </button>
      {open ? (
        <div
          id={id}
          data-testid="full-prompt"
          className="whitespace-pre-wrap rounded-lg border bg-muted/30 p-3 text-sm"
        >
          {text}
        </div>
      ) : null}
    </div>
  );
}
