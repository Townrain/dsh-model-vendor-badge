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
import type { Context as ClientContext } from '@deepseek-ai/cordis';
/**
 * Mount the vendor pill over the official per-session ModelDirectory.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
// NOTE: hand-synced with src/client/index.ts. The former
// `export declare const inject: string[]` is intentionally gone: the client
// half now requests its services through `ctx.inject` (soft dependency), so a
// renamed service can no longer park this entry in PENDING and fail the whole
// boot audit. Regenerate with `node build.mjs` when a dsh checkout that has
// been installed AND built is available (that script junctions its built
// client type packages; without them tsc has nothing to resolve).
