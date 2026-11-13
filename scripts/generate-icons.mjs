#!/usr/bin/env node
/**
 * Generate src/client/official-icons.generated.ts from the declarative
 * registry in icons/sources.json.
 *
 * WHY A GENERATOR
 * ---------------
 * The vendor seat paints one glyph per provider route. Which glyph belongs to
 * which route used to be hand-maintained inside a 264 KB generated TypeScript
 * file, so adding a vendor meant editing generated output — and the file had
 * already drifted: nine routes carried opencode's generic sparkle because the
 * upstream sprite itself ships that placeholder for vendors it has no mark for.
 *
 * The registry splits what changes at different rates:
 *   icons/sources.json          route -> source id, display label, tile color
 *   icons/cache/*.json          raw upstream path data (checked in, so a build
 *                               never needs the network)
 *   icons/local/*.svg           marks that are ours (the DeepSeek whale)
 *
 * Anything this script cannot resolve is a hard error, not a silent fallback:
 * a route pointed at a missing sprite id must fail the build, because the
 * failure mode in production is an invisible badge.
 *
 * usage:
 *   node scripts/generate-icons.mjs            # write the generated module
 *   node scripts/generate-icons.mjs --check    # verify it is up to date
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src', 'client', 'official-icons.generated.ts')
const check = process.argv.includes('--check')

const readJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'))
const sources = readJson('icons/sources.json')
const sprite = readJson(sources.caches.sprite).marks
const simple = readJson(sources.caches.simple)

/** Parse one SVG document into paths + its viewBox. */
function readSvg(rel) {
  const text = readFileSync(join(ROOT, rel), 'utf8')
  const viewBox = /viewBox="([^"]+)"/.exec(text)?.[1]
  if (viewBox === undefined) throw new Error(`generate-icons: ${rel} has no viewBox`)
  const paths = [...text.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => ({ d: m[1] }))
  if (paths.length === 0) throw new Error(`generate-icons: ${rel} has no path data`)
  return { viewBox, paths }
}

/** Normalize one upstream iconify body: strip fills, keep geometry. */
function fromIconify(entry, kind, id) {
  if (entry === undefined) throw new Error(`generate-icons: ${kind} has no icon "${id}"`)
  const body = String(entry.body ?? '')
  // Fill stripping is what makes every mark render in the theme's own tone;
  // the upstream multi-color fills would otherwise win over currentColor.
  const paths = [...body.matchAll(/<path([^>]*)\sd="([^"]+)"/g)].map((m) => {
    const attrs = m[1]
    const fillRule = /fill-rule="(evenodd|nonzero)"/.exec(attrs)?.[1]
    const clipRule = /clip-rule="(evenodd|nonzero)"/.exec(attrs)?.[1]
    const opacity = /opacity="([^"]+)"/.exec(attrs)?.[1]
    const path = { d: m[2] }
    if (fillRule !== undefined) path.fillRule = fillRule
    if (clipRule !== undefined) path.clipRule = clipRule
    if (opacity !== undefined) path.opacity = opacity
    return path
  })
  if (paths.length === 0) throw new Error(`generate-icons: ${kind} "${id}" has no path data`)
  const viewBox = entry.width !== undefined && entry.height !== undefined
    ? `0 0 ${entry.width} ${entry.height}`
    : '0 0 24 24'
  return { viewBox, paths }
}

/**
 * Upper bound on one glyph's total path-data length.
 *
 * The badge renders at 16px in a 24px seat. A mark whose geometry needs more
 * than this is not a logo at that size — it is either a full-bleed shape (the
 * opencode sprite carries a local vendor's solid rounded square, which renders
 * as a featureless black disc) or a high-detail illustration that collapses
 * into mud. Both look broken next to the other marks, and neither is worth the
 * bytes in a bundle that loads on every page. Such a route is rejected here, so
 * it falls back to the letter tile its brand color already describes, rather
 * than silently rendering something unrecognizable.
 */
const MAX_PATH_DATA = 12000

/** Whether one resolved mark is renderable at badge size. */
function acceptable(mark) {
  const total = mark.paths.reduce((sum, path) => sum + path.d.length, 0)
  return total <= MAX_PATH_DATA
}

const marks = {}
const unresolved = []
const rejected = []
for (const [route, ref] of Object.entries(sources.routes)) {
  const colon = ref.indexOf(':')
  const kind = ref.slice(0, colon)
  const id = ref.slice(colon + 1)
  try {
    if (kind === 'sprite') {
      const mark = sprite[id]
      if (mark === undefined) throw new Error(`sprite has no mark "${id}"`)
      marks[route] = mark
    } else if (kind === 'simple') {
      marks[route] = fromIconify(simple[id], 'simple-icons', id)
    } else if (kind === 'local') {
      marks[route] = readSvg(sources.local[id].file)
    } else {
      throw new Error(`unknown source kind "${kind}"`)
    }
    if (!acceptable(marks[route])) {
      rejected.push(`${route} -> ${ref}`)
      delete marks[route]
    }
  } catch (error) {
    unresolved.push(`${route} -> ${ref}: ${error.message}`)
  }
}
if (rejected.length > 0) {
  console.log('generate-icons: dropped ' + rejected.length + ' over-detailed glyph(s), they fall back to the letter tile:')
  for (const line of rejected) console.log('  ' + line)
}
if (unresolved.length > 0) {
  console.error('generate-icons: unresolved route sources:')
  for (const line of unresolved) console.error('  ' + line)
  process.exit(1)
}

const labels = Object.entries(sources.labels).sort(([a], [b]) => (a < b ? -1 : 1))
const colors = Object.entries(sources.colors).sort(([a], [b]) => (a < b ? -1 : 1))
const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

const lines = []
lines.push('// AUTO-GENERATED by scripts/generate-icons.mjs — do not edit by hand.')
lines.push('// Sources: icons/sources.json (route registry) + icons/cache/*.json (upstream')
lines.push('// path data) + icons/local/*.svg. Every mark is normalized to a single')
lines.push('// currentColor glyph so the theme owns the tone, matching the rest of the')
lines.push('// composer tool row.')
lines.push('//')
lines.push('// Regenerate with:  node scripts/generate-icons.mjs')
lines.push('')
lines.push('export interface OfficialPath { d: string; fillRule?: \'evenodd\' | \'nonzero\' | \'inherit\' | undefined; clipRule?: \'evenodd\' | \'nonzero\' | \'inherit\' | undefined; opacity?: string }')
lines.push('export interface OfficialMark { viewBox: string; paths: OfficialPath[] }')
lines.push('')
lines.push('/** Route id -> glyph. Keys are the provider route ids the ModelDirectory reports. */')
lines.push('export const GENERATED_OFFICIAL: Record<string, OfficialMark> = {')
for (const route of Object.keys(marks).sort()) {
  lines.push(`  ${quote(route)}: ${JSON.stringify(marks[route])},`)
}
lines.push('}')
lines.push('')
lines.push('/** Route id -> display label override (bare route names that are really a known vendor). */')
lines.push('export const GENERATED_LABELS: Record<string, string> = {')
for (const [key, value] of labels) lines.push(`  ${quote(key)}: ${quote(value)},`)
lines.push('}')
lines.push('')
lines.push('/** Route id -> tile background for routes with no glyph. */')
lines.push('export const GENERATED_COLORS: Record<string, string> = {')
for (const [key, value] of colors) lines.push(`  ${quote(key)}: ${quote(value)},`)
lines.push('}')
lines.push('')

const output = lines.join('\n')
if (check) {
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : ''
  if (current !== output) {
    console.error('generate-icons: ' + OUT + ' is stale — run node scripts/generate-icons.mjs')
    process.exit(1)
  }
  console.log('generate-icons: up to date (' + Object.keys(marks).length + ' routes)')
  process.exit(0)
}
writeFileSync(OUT, output)
console.log('generate-icons: wrote ' + Object.keys(marks).length + ' routes, ' +
  labels.length + ' labels, ' + colors.length + ' colors to ' + OUT)
