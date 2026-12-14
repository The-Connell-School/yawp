import { cn } from '~/utils/misc';

export function AssignmentTypeTileImage({
  imageId,
  src,
  alt = '',
  className,
}: {
  imageId?: string | null;
  /** A static image (e.g. the AP Lang tile), used ahead of imageId. */
  src?: string | null;
  alt?: string;
  className?: string;
}) {
  if (src || imageId) {
    return (
      <img
        src={src ?? `/api/image/course/${imageId}`}
        alt={alt}
        className={cn('object-cover', className)}
      />
    );
  }
  return (
    <div
      className={cn(
        'bg-gradient-to-br from-foreground/5 to-foreground/20',
        className
      )}
      aria-hidden
    />
  );
}
