/**
 * The vendor logo seat: a single small mark showing which provider serves the
 * current model, rendered into `conversation.input.right`, live off the
 * session's ModelDirectory store via useSyncExternalStore. Known providers
 * render their official opencode-dev sprite mark as a clean single-color
 * glyph (the same icons opencode's own UI shows, 16px like its size-4);
 * others get a brand-tile letter fallback. Renders nothing until the host
 * reports a current selection.
 */
import { type ReactNode } from 'react';
import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client';
import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client';
/** The injected business face: the session's shared directory store or null when unavailable. */
export interface VendorBadgeInjected {
    readonly directory: SnapshotStore<ModelDirectoryState> | null;
}
/** Inject the seat styles once; the disposer removes the tag on teardown. */
declare function installStyles(): () => void;
/**
 * Render the vendor logo seat; nothing until a host-confirmed selection
 * exists.
 * @param props - the injected directory store (or null when unavailable).
 * @returns the seat element, or null.
 */
export declare function VendorBadge({ directory }: VendorBadgeInjected): ReactNode;
export { installStyles };
