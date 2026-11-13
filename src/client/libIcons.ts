/**
 * Brand identity resolution for the vendor badge.
 *
 * All glyph data lives in `official-icons.generated.ts`, generated from the
 * declarative registry in `icons/sources.json` (see
 * `scripts/generate-icons.mjs`). This module owns only the lookup policy:
 *
 *   route id  ->  generated glyph  ->  generated label  ->  generated tile color
 *                 (else a letter tile over the route's brand color)
 *
 * The DeepSeek family resolves through a local SVG rather than an upstream
 * sprite: every DeepSeek route (the official API, the account-backed route,
 * and the bare `deepseek` alias) must paint the same whale, because they are
 * the same vendor served over different transports.
 */
import {
  GENERATED_COLORS,
  GENERATED_LABELS,
  GENERATED_OFFICIAL,
  type OfficialMark,
  type OfficialPath,
} from './official-icons.generated.ts'

/** Route-id to display-label overrides, keyed exactly like the glyph table. */
export const LABEL_OF: Record<string, string> = GENERATED_LABELS

/** Brand tile background color for providers without a glyph. */
const TILE_COLOR: Record<string, string> = GENERATED_COLORS

/** Every known glyph, keyed by provider route id. */
const OFFICIAL: Record<string, OfficialMark> = GENERATED_OFFICIAL

/** The mark kind a route renders with. */
export type BrandMark = 'official' | 'letter'

/** One resolved brand identity for a provider route. */
export interface Brand {
  /** Preferred display label, or null when the route has no override. */
  label: string | null
  /** Tile background for the letter fallback, or null when unmapped. */
  color: string | null
  /** Glyph paths, or null when the route has no mark. */
  paths: OfficialPath[] | null
  /** The glyph's own coordinate system, or null when the route has no mark. */
  viewBox: string | null
  /** Which rendering the seat must use. */
  mark: BrandMark
}

/**
 * Resolve the brand identity for a provider route id.
 * @param id - the provider route id from the directory.
 * @returns the resolved identity; unknown routes get a letter tile.
 */
export function brandOf(id: string): Brand {
  const official = OFFICIAL[id]
  if (official !== undefined) {
    return {
      label: LABEL_OF[id] ?? null,
      color: null,
      paths: official.paths,
      viewBox: official.viewBox,
      mark: 'official',
    }
  }
  return {
    label: LABEL_OF[id] ?? null,
    color: TILE_COLOR[id] ?? null,
    paths: null,
    viewBox: null,
    mark: 'letter',
  }
}

/**
 * Every route this build can paint a glyph for.
 * @returns the route ids, sorted, for diagnostics and tests.
 */
export function knownRoutes(): string[] {
  return Object.keys(OFFICIAL).sort()
}
