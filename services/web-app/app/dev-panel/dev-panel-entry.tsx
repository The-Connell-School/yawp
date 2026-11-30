import { lazy, Suspense, useEffect, useState } from 'react';
import type { DevPanelEnvBadge } from './dev-panel-types';

type DevPanelMountProps = {
  envBadge: DevPanelEnvBadge;
  previewAccessGateEnabled: boolean;
  previewAccessSeatLabel: string | null;
};

const LazyDevPanelMount = lazy(() =>
  import('./dev-panel-mount').then((module) => ({
    default: module.DevPanelMount,
  }))
);

export function DevPanelMount(props: DevPanelMountProps) {
  // Mount only after hydration. Server-rendering this lazy boundary leaves a
  // dehydrated Suspense boundary in the root, and any root re-render that
  // reaches it before its chunk loads (a loader revalidation, a prop change)
  // throws "This Suspense boundary received an update before it finished
  // hydrating" and client-renders the whole page.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  if (typeof __YAWP_DEV_PANEL_BUILD__ === 'undefined' || !__YAWP_DEV_PANEL_BUILD__) {
    return null;
  }
  if (!hydrated) return null;
  // Lazy-load the panel so /auth/login and other routes do not eagerly execute
  // dev-panel client effects during unified-signon fetcher flows (#958 regression).
  return (
    <Suspense fallback={null}>
      <LazyDevPanelMount {...props} />
    </Suspense>
  );
}