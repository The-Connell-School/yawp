import { useState } from 'react';
import { FileText, MessageSquareText } from 'lucide-react';
import type { SourcePacket } from '~/domain/source-packets/source-packet';
import { cn } from '~/utils/misc';
import { SourcePacketColumn } from './source-packet-column';

/**
 * The classic editor's right-hand rail when the assignment has sources (Brian,
 * Dec 10, 2026): the blue Tutor on the left, the document in the middle, and
 * Sources | Comments tabs on the right, the same layout as the AP History DBQ
 * view Brian approved. Sources always sit to the right of the document.
 */
export function SourcePacketSideRail({
  packet,
  storageKey,
  comments,
  className,
}: {
  packet: SourcePacket;
  storageKey: string;
  comments: React.ReactNode;
  className?: string;
}) {
  const [tab, setTab] = useState<'sources' | 'comments'>('sources');
  const sourcesLabel = packet.sources.length === 1 ? 'Passage' : 'Sources';
  return (
    <aside
      data-testid="source-packet-side-rail"
      aria-label="Sources and comments"
      className={cn(
        'flex h-full min-h-0 w-[min(460px,36vw)] shrink-0 flex-col border-l bg-white',
        className
      )}
    >
      <div className="flex shrink-0 items-center border-b bg-white px-3">
        <RailTab
          label={sourcesLabel}
          icon={<FileText size={14} />}
          active={tab === 'sources'}
          onClick={() => setTab('sources')}
        />
        <RailTab
          label="Comments"
          icon={<MessageSquareText size={14} />}
          active={tab === 'comments'}
          onClick={() => setTab('comments')}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'sources' ? (
          <SourcePacketColumn
            packet={packet}
            storageKey={storageKey}
            collapsible={false}
            className="w-full border-l-0"
          />
        ) : (
          comments
        )}
      </div>
    </aside>
  );
}

function RailTab({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition',
        active
          ? 'border-primary font-medium text-foreground'
          : 'border-transparent text-muted-foreground hover:text-foreground'
      )}
    >
      {icon}
      {label}
    </button>
  );
}
