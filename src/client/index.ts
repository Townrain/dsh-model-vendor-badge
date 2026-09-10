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
// dsh 0.1.5 迁移：`@deepseek-ai/dsh-client-runtime` 已从生态中移除。
//   ClientContext → @deepseek-ai/cordis 的 Context（0.1.5 客户端包一律如此别名）
//   SessionId     → @deepseek-ai/dsh-session/types（ui-conversation 插槽声明的同一来源）
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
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
      // Addressed subagent sessions have no composer model seat either; hand
      // back a null resolver so the seat renders nothing and never retries.
      if (ctx.sessions.subagentAddress(sessionId) !== undefined) return { resolve: null }
      // Deliberately NOT resolved here. The slot host caches this face per
      // entry (`sessionInjectCache`), so a resolution that races the model
      // services coming up would pin `null` for the entry's whole life —
      // that is exactly "visible until you reload, then gone forever".
      // Hand the seat a resolver instead and let it retry until it answers.
      return {
        resolve: () => {
          try { return ctx.modelDirectories.directoryFor(sessionId).store }
          catch { return null }
        },
      }
    },
  }, VendorBadge))
}
