/**
 * Brand identity resolution for the vendor badge.
 *
 * Official marks come from opencode-dev's UI sprite (generated in
 * official-icons.generated.ts); the DeepSeek sprite entry is overridden with
 * the whale icon opencode's own model rows use. Unknown route ids fall back
 * to a letter tile over a brand color.
 */
import { GENERATED_OFFICIAL, type OfficialMark, type OfficialPath } from './official-icons.generated.ts'

/** Route-id to display-label overrides (bare route names that are really a known vendor). */
export const LABEL_OF: Record<string, string> = {
  'opencode-github': 'OpenCode',
  'opencode': 'OpenCode',
  'opencode-go': 'OpenCode',
  'deepseek': 'DeepSeek',
  'deepseek-official': 'DeepSeek',
}

/** Brand tile background color for providers without an official sprite mark. */
const TILE_COLOR: Record<string, string> = {
  'deepseek': '#4D6BFE',
  'deepseek-official': '#4D6BFE',
  'ollama-cloud': '#A3A3A3',
  'github-copilot': '#24292F',
  'moonshotai': '#3B82F6',
  'moonshotai-cn': '#3B82F6',
  'google': '#4285F4',
  'google-vertex': '#4285F4',
  'qwen': '#6D28D9',
  'qwen-token-plan': '#6D28D9',
  'qwen-token-plan-cn': '#6D28D9',
  'anthropic': '#D97757',
  'openrouter': '#7C5CFF',
  'nvidia': '#76B900',
  'minimax': '#8B5CF6',
  'minimax-cn': '#8B5CF6',
  'ollama': '#A3A3A3',
}

/** The sprite's deepseek symbol is a 40x40 letter-style mark; the whale is the correct brand. */
const DEEPSEEK_WHALE: OfficialPath = { d: 'M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.249-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 0 1-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 0 0-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 0 1-.465.137 9.597 9.597 0 0 0-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 0 0 1.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 0 1 1.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 0 1 .415-.287.302.302 0 0 1 .2.288.306.306 0 0 1-.31.307.303.303 0 0 1-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 0 1-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 0 1 .016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 0 1-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z' }

/** All official marks: the full opencode sprite, with DeepSeek corrected. */
const OFFICIAL: Record<string, OfficialMark> = {
  ...GENERATED_OFFICIAL,
  'deepseek': { viewBox: '0 0 24 24', paths: [DEEPSEEK_WHALE] },
  'deepseek-official': { viewBox: '0 0 24 24', paths: [DEEPSEEK_WHALE] },
}

/** The mark kind a route renders with. */
export type BrandMark = 'official' | 'letter' | null

/**
 * Resolve the brand identity for a provider route id.
 * @param id - the provider route id from the directory.
 */
export function brandOf(id: string): { label: string | null; color: string | null; paths: OfficialPath[] | null; viewBox: string | null; mark: BrandMark } {
  const official = OFFICIAL[id]
  if (official !== undefined) {
    return { label: LABEL_OF[id] ?? null, color: null, paths: official.paths, viewBox: official.viewBox, mark: 'official' }
  }
  return { label: LABEL_OF[id] ?? null, color: TILE_COLOR[id] ?? null, paths: null, viewBox: null, mark: 'letter' }
}