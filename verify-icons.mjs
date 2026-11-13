#!/usr/bin/env node
/**
 * Coverage assertions for the generated icon registry.
 *
 * verify-client.mjs proves the bundle still plugs into the loader; this proves
 * the DATA behind the seat is complete. The failure it guards is silent: a
 * route with no glyph still renders (a letter tile), so nothing errors when a
 * vendor is added to the catalog but forgotten in icons/sources.json.
 *
 * Checks:
 *   1. every DeepSeek route paints the same whale (one vendor, one mark)
 *   2. no route resolves to a placeholder glyph
 *   3. every catalog route pi-ai can report has a glyph or an explicit letter
 *      fallback with a brand color
 *   4. the generated module is in sync with icons/sources.json
 *
 * usage: node verify-icons.mjs [--check-generated]
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const generated = await import(pathToFileURL(join(ROOT, 'src/client/official-icons.generated.ts')).href)
  .catch(async () => {
    // Node cannot import .ts directly in every version; strip the types instead.
    const text = readFileSync(join(ROOT, 'src/client/official-icons.generated.ts'), 'utf8')
    const js = text
      .replace(/^export interface .*$/gm, '')
      .replace(/: Record<string, (?:OfficialMark|string)>/g, '')
      .replace(/ as const/g, '')
    const factory = new Function(js + '\nreturn { GENERATED_OFFICIAL, GENERATED_LABELS, GENERATED_COLORS }')
    return factory()
  })

const { GENERATED_OFFICIAL, GENERATED_LABELS, GENERATED_COLORS } = generated
const sources = JSON.parse(readFileSync(join(ROOT, 'icons/sources.json'), 'utf8'))

let failures = 0
const check = (condition, label, detail) => {
  if (condition) { console.log('  PASS  ' + label); return }
  failures += 1
  console.log('  FAIL  ' + label + (detail === undefined ? '' : ' — ' + detail))
}

console.log('[1] DeepSeek family shares one mark')
const deepseekRoutes = ['deepseek', 'deepseek-official', 'deepseek-account', 'deepseek-reasoner']
const whale = GENERATED_OFFICIAL.deepseek
check(whale !== undefined, 'deepseek has a mark')
for (const route of deepseekRoutes) {
  const mark = GENERATED_OFFICIAL[route]
  check(mark !== undefined && JSON.stringify(mark) === JSON.stringify(whale),
    route + ' paints the same whale as deepseek')
}

console.log('\n[2] no placeholder glyph reached the registry')
const spriteCache = JSON.parse(readFileSync(join(ROOT, sources.caches.sprite), 'utf8'))
const placeholders = new Set(spriteCache.placeholders ?? [])
const placeholderRoutes = Object.entries(sources.routes)
  .filter(([, ref]) => ref.startsWith('sprite:') && placeholders.has(ref.slice('sprite:'.length)))
  .map(([route]) => route)
check(placeholderRoutes.length === 0, 'no route is wired to an upstream placeholder',
  placeholderRoutes.join(', '))

console.log('\n[3] catalog routes have a brand identity')
// Every route the installed pi-ai catalog can report, plus the harness-owned
// routes (the DeepSeek adapters, pi-ai manual gateways) that sit outside it.
const CATALOG = [
  'amazon-bedrock', 'ant-ling', 'anthropic', 'azure', 'baseten', 'cerebras',
  'cloudflare-ai-gateway', 'cloudflare-workers-ai', 'deepseek', 'fireworks',
  'github-copilot', 'google', 'google-vertex', 'groq', 'huggingface',
  'kimi-coding', 'meta', 'minimax', 'minimax-cn', 'mistral', 'moonshotai',
  'moonshotai-cn', 'nvidia', 'openai', 'openai-codex', 'opencode', 'opencode-go',
  'openrouter', 'qwen-token-plan', 'qwen-token-plan-cn', 'qwen-token-plan-individual',
  'radius', 'together', 'typesafe', 'vercel-ai-gateway', 'xai', 'xiaomi',
  'xiaomi-token-plan-ams', 'xiaomi-token-plan-cn', 'xiaomi-token-plan-sgp',
  'zai', 'zai-coding-cn', 'deepseek-official', 'deepseek-account',
  'ollama', 'ollama-cloud', 'workbuddy', 'free',
]
const unmarked = CATALOG.filter((route) =>
  GENERATED_OFFICIAL[route] === undefined
  && GENERATED_COLORS[route] === undefined
  && GENERATED_LABELS[route] === undefined)
check(unmarked.length === 0, 'every catalog route has a glyph, a label, or a tile color',
  unmarked.join(', '))

console.log('\n[4] generated module matches icons/sources.json')
try {
  execFileSync(process.execPath, [join(ROOT, 'scripts/generate-icons.mjs'), '--check'], { stdio: 'inherit' })
  check(true, 'scripts/generate-icons.mjs --check')
} catch {
  check(false, 'scripts/generate-icons.mjs --check', 'run the generator to refresh the module')
}

console.log('\nroutes with a glyph: ' + Object.keys(GENERATED_OFFICIAL).length
  + ' | labels: ' + Object.keys(GENERATED_LABELS).length
  + ' | tile colors: ' + Object.keys(GENERATED_COLORS).length)
console.log(failures === 0 ? 'RESULT: all checks passed' : 'RESULT: ' + failures + ' check(s) FAILED')
process.exit(failures === 0 ? 0 : 1)
