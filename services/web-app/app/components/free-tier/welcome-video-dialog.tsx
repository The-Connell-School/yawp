import { Maximize2, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { WELCOME_VIDEO, WELCOME_VIDEO_TITLE } from '~/domain/free-tier/welcome-video';

export const WELCOME_VIDEO_DESCRIPTION = `Brian Connell on getting started. About ${WELCOME_VIDEO.minutes} minutes.`;

export const WELCOME_VIDEO_REPLAY_HINT =
  'You can watch it again anytime from Help in the menu.';

const VIDEO_LABEL =
  'Brian Connell welcomes you to Yawp! He suggests making a Class Starter your first assignment and trying it from the student view, explains how the Tutor helps without writing for students, and shares why students should write in class.';

/**
 * Brian's welcome video in a pop-up. It opens ready to play and waits for the
 * teacher to press Play: browsers block video with sound from starting on its
 * own, and a voice that starts by itself in a classroom is a surprise.
 */
export function WelcomeVideoDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!open) setStarted(false);
  }, [open]);

  function play() {
    const video = videoRef.current;
    if (!video) return;
    setStarted(true);
    void video.play().catch(() => setStarted(false));
  }

  /** Full screen, for a teacher who wants it bigger. It starts the video too. */
  function fullScreen() {
    const video = videoRef.current;
    if (!video) return;
    play();
    void video.requestFullscreen?.().catch(() => {});
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="welcome-video-dialog"
        className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-xl gap-0 overflow-y-auto rounded-xl p-0 sm:rounded-xl"
      >
        <DialogHeader className="space-y-1 px-5 pb-4 pt-5 pr-12 text-left">
          <DialogTitle className="text-xl font-bold">{WELCOME_VIDEO_TITLE}</DialogTitle>
          <DialogDescription>{WELCOME_VIDEO_DESCRIPTION}</DialogDescription>
        </DialogHeader>
        <div className="relative bg-black">
          <video
            ref={videoRef}
            data-testid="welcome-video"
            className="block aspect-video h-auto w-full"
            controls={started}
            playsInline
            preload="metadata"
            poster={WELCOME_VIDEO.poster}
            width={WELCOME_VIDEO.width}
            height={WELCOME_VIDEO.height}
            aria-label={VIDEO_LABEL}
            onPlay={() => setStarted(true)}
          >
            <source src={WELCOME_VIDEO.src} type="video/mp4" />
          </video>
          {started ? null : (
            <button
              type="button"
              onClick={play}
              data-testid="welcome-video-play"
              aria-label="Play the welcome video"
              className="group absolute inset-0 flex items-end justify-start bg-black/15 p-[4%] transition-colors hover:bg-black/5 focus-visible:outline-none"
            >
              <span className="inline-flex items-center gap-2 rounded-full bg-primary px-3.5 py-1.5 text-sm sm:px-6 sm:py-3 sm:text-base font-semibold text-primary-foreground shadow-lg transition-transform group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-white/70">
                <Play className="size-4 fill-current sm:size-5" aria-hidden />
                Play
              </span>
            </button>
          )}
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{WELCOME_VIDEO_REPLAY_HINT}</p>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              data-testid="welcome-video-full-screen"
              onClick={fullScreen}
            >
              <Maximize2 className="size-4" aria-hidden />
              Full screen
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="welcome-video-close"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
