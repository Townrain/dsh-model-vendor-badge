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

/**
 * Client services this half needs, in the order they are reported.
 *
 * Requested through `ctx.inject` (soft) — never as a module-level `inject`
 * export, which would make this entry's activation conditional on those names
 * and let a single renamed service fail the entire boot audit. This list is
 * also the compatibility probe's subject, so a future rename is named in one
 * console warning instead of showing up as a silently missing badge.
 */
const SERVICES = ['slots', 'sessions', 'modelDirectories'] as const

/**
 * Mount the vendor pill over the official per-session ModelDirectory.
 *
 * The three services are requested as SOFT dependencies — the `ctx.inject`
 * callback form — and deliberately NOT as a module-level `export const
 * inject` list. That distinction is a STARTUP-SAFETY property:
 *
 *   export const inject = [...]  → the loader entry's own fiber stays PENDING
 *                                  until every name resolves (cordis
 *                                  `_getState()` returns 0 while any injected
 *                                  service is missing), and dsh's boot audit
 *                                  then fails the WHOLE boot: on the host
 *                                  `assertEntriesActivated` (dsh-app-boot), in
 *                                  the browser `assertEntriesActive`
 *                                  (dsh-client-web/boot.ts) → "Failed to load
 *                                  plugins" and no UI at all.
 *   ctx.inject([...], cb)        → this entry activates immediately; `cb` runs
 *                                  once the services are up. A renamed or
 *                                  removed service costs this one badge.
 *
 * Dsh's own client packages use exactly this pattern
 * (dsh-client-ui-model-selection: `ctx.inject(['slots','modelDirectories'], …)`).
 *
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  // The soft form below removes the PENDING hazard, but apply() still runs on
  // this plugin's OWN loader entry fiber: a synchronous throw here marks the
  // entry FAILED, and the boot audit then fails the whole surface. The
  // realistic trigger is `ctx.inject` itself — it is a cordis *registry mixin*,
  // not a Context method, and 0.1.5 already performed a rename of exactly this
  // kind on dsh-client-runtime. Swallow it so drifted cordis costs this badge,
  // not the whole boot.
  try {
  ctx.inject(['slots', 'sessions', 'modelDirectories'], (scope) => {
    scope.effect(installStyles, 'dsh-model-vendor-badge: styles')
    scope.slots.inject('conversation.input.right', () => scope.slots.register({
      name: 'conversation.input.right',
      id: 'model-vendor-badge',
      order: 100,
      inject: (sessionId: SessionId): VendorBadgeInjected => {
        // Addressed subagent sessions have no composer model seat either; hand
        // back a null resolver so the seat renders nothing and never retries.
        if (scope.sessions.subagentAddress(sessionId) !== undefined) return { resolve: null }
        // Deliberately NOT resolved here. The slot host caches this face per
        // entry (`sessionInjectCache`), so a resolution that races the model
        // services coming up would pin `null` for the entry's whole life —
        // that is exactly "visible until you reload, then gone forever".
        // Hand the seat a resolver instead and let it retry until it answers.
        return {
          resolve: () => {
            try { return scope.modelDirectories.directoryFor(sessionId).store }
            catch { return null }
          },
        }
      },
    }, VendorBadge))
  })

  // Fail soft AND loud. The diagnostic MUST live outside the callback: when a
  // service name is gone the callback never runs, so a check inside it would
  // stay silent on exactly the case it exists to report — printing "the badge
  // silently disappeared" as the only symptom, which is its own long trip.
  // One deferred check keeps the healthy path silent (services are present by
  // the time boot settles) and names a genuinely incompatible dsh.
  const probe = setTimeout(() => {
    const missing = SERVICES.filter((name) => ctx.get(name) === undefined)
    if (missing.length === 0) return
    console.warn(
      `[dsh-model-vendor-badge] missing client service(s): ${missing.join(', ')} — ` +
      'this plugin is incompatible with the current dsh version, so the badge is skipped. ' +
      'It stays inert instead of blocking startup.',
    )
  }, 2000)
  if (typeof probe === 'object' && probe !== null && 'unref' in probe) probe.unref()
  } catch (error) {
    console.warn('[dsh-model-vendor-badge] apply() failed on this dsh — the badge is skipped instead of blocking startup:', error)
  }
}
