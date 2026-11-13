#!/usr/bin/env node
/**
 * Startup-safety audit for a dsh client-half plugin bundle.
 *
 * WHY THIS EXISTS
 * ---------------
 * dsh treats "every plugin activated" as a precondition for starting at all:
 *
 *   host    - dsh-app-boot: assertEntriesLoaded + assertEntriesActivated
 *   browser - @deepseek-ai/dsh-client-web/src/boot.ts: assertEntriesActive
 *
 * A plugin that declares a module-level inject list (an ES `export const
 * inject = [...]`, which esbuild carries into the bundle as a top-level binding
 * plus an `inject: () => inject` export getter) makes its own loader entry
 * depend on those service names. cordis keeps such a fiber at state 0 (PENDING)
 * while any name is unresolved - forever, if a future dsh renamed or removed the
 * service. The boot audit then fails the WHOLE surface.
 *
 * The soft form - `ctx.inject([...], (scope) => ...)` - keeps the entry
 * activating immediately and defers the binding to a child fiber, so a renamed
 * service costs that one feature instead of the whole boot.
 *
 * WHAT THIS SCRIPT CHECKS (static, no running instance needed)
 *   1. the bundle exports NO hard inject gate (six binding forms, not one)
 *   2. every runtime require() target is a platform seed word, where the seed
 *      set is DERIVED from the shipped frontend rather than hardcoded
 *   3. the bundle is valid JavaScript that registers its factory
 *
 * It cannot prove apply() registers anything - that needs a running instance.
 * Nor can it prove apply() never throws: a synchronous throw in apply() is still
 * fatal to the loader entry. See the README section on verification.
 *
 * usage: node scripts/startup-safety-audit.mjs [path/to/client.js]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The platform seed words - the ONLY specifiers the frozen module table answers
 * without a boot-graph row.
 *
 * Derived from the shipped frontend bundle, never hardcoded. A hardcoded copy is
 * unsound in BOTH directions and a review caught an earlier version of this file
 * doing exactly that: it listed an invented `scheduler` (a fatal require passed
 * the audit) while omitting the real seeds `@deepseek-ai/cordis`,
 * `dsh-client-store`, `dsh-client-ui-slots`, `dsh-client-ui-primitives` and
 * `dsh-client-ui-dockkit` (a legal require failed it). The authoritative source
 * is PLATFORM_MODULES in packages/client/web/src/platform.ts; its shipped form is
 * the staticModules literal inside the frontend bundle.
 *
 * @returns {Set<string>|null} the seed specifiers, or null when the frontend
 *   cannot be located (the seed check is then skipped rather than guessed).
 */
function extractSeedWords() {
  // Resolve the shipped frontend through node's own algorithm from the anchors
  // that can actually see it. The script's own location is tried first (it
  // works once the plugin sits in a profile's node_modules); a bare dev
  // checkout has no node_modules of its own, so the Harness home and the
  // global install are tried as well.
  const harnessHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  const anchors = [
    fileURLToPath(import.meta.url),
    join(harnessHome, 'profiles', 'web', 'package.json'),
    join(harnessHome, 'profiles', 'package.json'),
    join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'),
    join(dirname(process.execPath), 'node_modules', '@deepseek-ai', 'dsh', 'package.json'),
  ]

  let assets
  for (const anchor of anchors) {
    try {
      const manifest = createRequire(anchor).resolve('@deepseek-ai/dsh-web-frontend/package.json')
      const dir = join(dirname(manifest), 'dist', 'assets')
      if (existsSync(dir)) { assets = dir; break }
    } catch {
      // this anchor cannot see the frontend; try the next
    }
  }
  if (assets === undefined) return null

  const bundle = readdirSync(assets).filter((name) => /^index-.*[.]js$/.test(name))[0]
  if (bundle === undefined) return null
  const source = readFileSync(join(assets, bundle), 'utf8')

  // staticModules is built as `return{react:...,"react/jsx-runtime":...,...}`.
  const anchor = source.indexOf('return{react:')
  if (anchor < 0) return null
  const open = source.indexOf('{', anchor)
  let depth = 0
  let end = -1
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    else if (source[i] === '}') { depth -= 1; if (depth === 0) { end = i; break } }
  }
  if (end < 0) return null

  const words = new Set()
  const keyPattern = /(?:"([^"]+)"|'([^']+)'|([A-Za-z@][\w@./-]*))\s*:/g
  for (const match of source.slice(open, end).matchAll(keyPattern)) {
    const word = match[1] ?? match[2] ?? match[3]
    if (word !== undefined && word !== '') words.add(word)
  }
  return words.size === 0 ? null : words
}

const SEED_WORDS = extractSeedWords()

const bundlePath = resolve(process.argv[2] ?? join(ROOT, 'lib', 'client.js'))
const failures = []
const notes = []

if (!existsSync(bundlePath)) {
  console.error('startup-safety: no bundle at ' + bundlePath)
  process.exit(2)
}
const source = readFileSync(bundlePath, 'utf8')

// ---- 0. it must at least be JavaScript that registers a factory ----
try {
  // Parse only; executing would need the browser facade.
  new Function(source)
} catch (error) {
  failures.push('bundle is not valid JavaScript: ' + error.message)
}
if (!source.includes('__ModuleLoader__.load(')) {
  failures.push('bundle never calls window.__ModuleLoader__.load({ id, factory })')
}
const idMatch = /__ModuleLoader__[.]load\(\s*\{\s*id:\s*['"]([^'"]+)['"]/.exec(source)
const bundleId = idMatch === null ? null : idMatch[1]

// ---- 1. no hard inject gate ----
// Comments are stripped first so documentation that NAMES the anti-pattern is
// not mistaken for the anti-pattern.
const code = source
  .replace(/[/][*][\s\S]*?[*][/]/g, '')
  .replace(/(^|[^:])\/\/[^\n]*/g, '$1')

const gatePatterns = [
  [/(^|\n)\s*(?:var|let|const)?\s*inject\s*=\s*\[/, 'module-level inject list'],
  [/\binject\s*:\s*\(\s*\)\s*=>\s*inject\b/, 'export getter table entry'],
  [/\bexports[.]inject\s*=/, 'exports.inject assignment'],
  [/\bmodule[.]exports[.]inject\s*=/, 'module.exports.inject assignment'],
  [/\bObject[.]assign\(\s*(?:module[.])?exports\s*,\s*\{[^}]*\binject\b/, 'Object.assign onto exports'],
  [/(^|\n)\s*export\s+(?:const|let|var)\s+inject\b/, 'ES export of inject'],
]
let gateFound = false
for (const [pattern, label] of gatePatterns) {
  const hit = pattern.exec(code)
  if (hit === null) continue
  gateFound = true
  failures.push('hard inject gate (' + label + '): ' + hit[0].trim())
}

const softUses = [...code.matchAll(/[.]inject\(\s*\[([^\]]*)\]/g)].map((match) => match[1].trim())
if (softUses.length > 0) notes.push('soft ctx.inject dependencies: ' + softUses.join(' | '))

// ---- 2. runtime require surface must stay inside the seed words ----
const requires = [...code.matchAll(/(?<![\w$.])require\(\s*(['"])([^'"]+)\1\s*\)/g)].map((match) => match[2])
const unique = [...new Set(requires)].sort()
if (SEED_WORDS === null) {
  notes.push('seed words unreadable from the shipped frontend - require() targets were NOT verified')
} else {
  const foreign = unique.filter((spec) => !SEED_WORDS.has(spec))
  if (foreign.length > 0) {
    failures.push('runtime require() outside the platform seed words: ' + foreign.join(', ') +
      '  (the frozen module table throws "missed the module table" at materialization)')
  }
}

// ---- report ----
console.log('startup-safety audit: ' + bundlePath)
console.log('  bundle id            : ' + (bundleId ?? '(not found)'))
console.log('  runtime require()    : ' + (unique.length === 0 ? '(none)' : unique.join(', ')))
console.log('  hard inject gate     : ' + (gateFound ? 'PRESENT' : 'none'))
console.log('  platform seed words  : ' + (SEED_WORDS === null ? '(unreadable)' : [...SEED_WORDS].length + ' derived from the shipped frontend'))
for (const note of notes) console.log('  note                 : ' + note)
// Precise, not absolute: this audit proves the ACTIVATION gate and the runtime
// require surface, both of which are cross-version hazards this file can see.
// It cannot prove apply() never throws, and it cannot prove a future dsh keeps
// providing the platform seed words at all.
console.log('  verdict              : ' + (failures.length === 0
  ? 'PASS - no hard activation gate, no out-of-table require'
  : 'FAIL'))
for (const failure of failures) console.log('    !! ' + failure)
process.exit(failures.length === 0 ? 0 : 1)
