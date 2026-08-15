/**
 * dsh-model-vendor-badge — client half: a vendor pill in the composer tool
 * row (`conversation.input.right`, the list seat immediately left of the
 * model selector), showing which provider serves the current model. It reads
 * the SAME per-session ModelDirectory the model seat renders from
 * (`ctx.modelDirectories`), so a selection change anywhere — the seat menu,
 * the /model popup, the host — updates the pill live.
 *
 * Pure presentation: no host code, no RPC, no settings. Unknown provider ids
 * fall back to the provider's own display name with a neutral dot; addressed
 * subagent sessions and unresolvable scopes render nothing.
 */
import type { ClientContext, SessionId } from '@deepseek-ai/dsh-client-runtime/client'
import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
// Type-only: pulls the ui-conversation SlotMap merge ('conversation.input.right').
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { VendorBadge, installStyles, type VendorBadgeInjected } from './VendorBadge.tsx'

/** Services this plugin reads; the loader injects them onto the client ctx. */
export const inject = ['slots', 'sessions', 'modelDirectories']

/**
 * Mount the vendor pill over the official per-session ModelDirectory.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(installStyles, 'dsh-model-vendor-badge: styles')
  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
    name: 'conversation.input.right',
    id: 'model-vendor-badge',
    order: 100,
    inject: (sessionId: SessionId): VendorBadgeInjected => {
      // Addressed subagent sessions have no composer model seat either; the
      // directory store would stay empty there, so skip it outright.
      if (ctx.sessions.subagentAddress(sessionId) !== undefined) return { directory: null }
      try {
        return { directory: ctx.modelDirectories.directoryFor(sessionId).store }
      } catch {
        // Unknown session scope: nothing to badge yet.
        return { directory: null }
      }
    },
  }, VendorBadge))
}
