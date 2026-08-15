/**
 * Brand identity resolution for the vendor badge.
 *
 * Official marks come from opencode-dev's UI sprite (generated in
 * official-icons.generated.ts); the DeepSeek sprite entry is overridden with
 * the whale icon opencode's own model rows use. Unknown route ids fall back
 * to a letter tile over a brand color.
 */
import { type OfficialPath } from './official-icons.generated.ts';
/** Route-id to display-label overrides (bare route names that are really a known vendor). */
export declare const LABEL_OF: Record<string, string>;
/** The mark kind a route renders with. */
export type BrandMark = 'official' | 'letter' | null;
/**
 * Resolve the brand identity for a provider route id.
 * @param id - the provider route id from the directory.
 */
export declare function brandOf(id: string): {
    label: string | null;
    color: string | null;
    paths: OfficialPath[] | null;
    viewBox: string | null;
    mark: BrandMark;
};
