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
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client';
/** Services this plugin reads; the loader injects them onto the client ctx. */
export declare const inject: string[];
/**
 * Mount the vendor pill over the official per-session ModelDirectory.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
