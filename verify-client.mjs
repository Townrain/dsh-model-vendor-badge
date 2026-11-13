/**
 * Behavioral smoke test for the BUILT lib/client.js — no browser, no running
 * dsh instance. Answers the questions static scanning cannot:
 *
 *   1. does the bundle still register itself through __ModuleLoader__?
 *   2. does it expose NO module-level inject gate (the startup hazard)?
 *   3. HEALTHY path: apply() reaches slots.register() with the expected seat?
 *   4. DEGRADED path (a service missing, i.e. a future dsh rename): does the
 *      fiber still activate and merely warn, instead of parking forever?
 *
 * Usage: node verify-client.mjs [--bundle <path>]
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const at = process.argv.indexOf('--bundle')
const bundlePath = at === -1 ? join(ROOT, 'lib', 'client.js') : process.argv[at + 1]
const source = readFileSync(bundlePath, 'utf8')

let failures = 0
const ok = (label) => console.log(`  PASS  ${label}`)
const bad = (label, detail) => { failures += 1; console.log(`  FAIL  ${label}${detail === undefined ? '' : ` — ${detail}`}`) }
const check = (condition, label, detail) => (condition ? ok(label) : bad(label, detail))

// ---- capture the registration the browser-side loader would receive ----
let def = null
globalThis.window = { __ModuleLoader__: { load: (d) => { def = d } } }

const reactStub = {
  useSyncExternalStore: (_s, getSnapshot) => getSnapshot(),
  useState: (v) => [v, () => {}],
  useEffect: () => {},
  useLayoutEffect: () => {},
  useMemo: (f) => f(),
  useRef: (v) => ({ current: v }),
  useCallback: (f) => f,
  createElement: (type, props, ...kids) => ({ type, props: { ...props, children: kids } }),
}
const jsxStub = { jsx: (t, p, k) => ({ type: t, props: p ?? {}, key: k }), jsxs: (t, p, k) => ({ type: t, props: p ?? {}, key: k }), Fragment: Symbol('Fragment') }
const requireStub = (spec) => {
  if (spec === 'react') return reactStub
  if (spec === 'react/jsx-runtime') return jsxStub
  throw new Error(`require("${spec}") missed the module table`)
}

console.log(`bundle: ${bundlePath} (${source.length} bytes)\n`)
console.log('[1] registration + export face')
new Function(source)()
check(def !== null, '__ModuleLoader__.load called')
if (def === null) process.exit(1)
check(def.id === 'dsh-model-vendor-badge', 'handoff id equals the package name', def.id)

const mod = def.factory(requireStub)
const exported = Object.keys(mod)
console.log(`        exports: ${exported.join(', ') || '(none)'}`)
check(typeof mod.apply === 'function', 'exports apply()')
// THE core regression guard: a module-level inject export is the activation
// gate that can park the entry forever and fail the whole boot audit.
check(mod.inject === undefined, 'exports NO module-level inject gate', JSON.stringify(mod.inject))

// ---- a context stub with both the new callback form and the old property form ----
function makeCtx(present) {
  const registrations = []
  const warns = []
  const touched = []
  const scope = {
    get: (name) => { touched.push(name); return present.includes(name) ? { name } : undefined },
    effect: (fn) => fn(),
    inject: (names, cb) => { touched.push(...names); cb(scope) },
  }
  const ctx = {
    inject: (names, cb) => { touched.push(...names); if (names.every((n) => present.includes(n))) cb(scope) },
    effect: (fn) => fn(),
    slots: scope.slots,
    // The real ctx.get(name) is the plugin's compatibility probe; it must
    // answer with the same presence set the callback gate uses.
    get: (name) => { touched.push(name); return present.includes(name) ? { name } : undefined },
    sessions: { subagentAddress: () => undefined },
    modelDirectories: { directoryFor: () => ({ store: null }) },
  }
  scope.slots = {
    inject: (name, cb) => cb(),
    register: (options, Component) => { registrations.push({ options, Component }) },
  }
  const realWarn = console.warn
  const realSetTimeout = globalThis.setTimeout
  console.warn = (...args) => { warns.push(args.join(' ')) }
  // The plugin's incompatibility probe is deferred; run it inline so this
  // harness also proves the DEGRADED path is reported (not just that it is quiet).
  globalThis.setTimeout = (fn) => { fn(); return { unref: () => {} } }
  try { mod.apply(ctx) } finally {
    console.warn = realWarn
    globalThis.setTimeout = realSetTimeout
  }
  return { registrations, warns, touched: [...new Set(touched)] }
}

const ALL = ['slots', 'sessions', 'modelDirectories']

console.log('\n[2] HEALTHY path (all services present)')
const healthy = makeCtx(ALL)
check(healthy.warns.length === 0, 'no spurious warning', healthy.warns.join(' | '))
check(healthy.registrations.length === 1, 'exactly one slot registration', String(healthy.registrations.length))
if (healthy.registrations.length === 1) {
  const { options } = healthy.registrations[0]
  console.log(`        seat: ${options.name} id=${options.id} order=${options.order}`)
  check(options.name === 'conversation.input.right', 'registered into conversation.input.right', options.name)
  check(options.id === 'model-vendor-badge', 'registration id', options.id)
  check(typeof options.inject === 'function', 'slot inject face present (not a module gate)')
}

console.log('\n[3] DEGRADED path (modelDirectories renamed by a future dsh)')
const degraded = makeCtx(['slots', 'sessions'])
check(degraded.registrations.length === 0, 'registers nothing when a service is absent')
check(degraded.warns.some((line) => line.includes('missing client service') && line.includes('modelDirectories')), 'warns, naming the missing service', degraded.warns.join(' | ') || '(no warning!)')

console.log('\n[4] DEGRADED path (slots itself missing)')
const noSlots = makeCtx(['sessions', 'modelDirectories'])
check(noSlots.registrations.length === 0, 'registers nothing')
check(noSlots.warns.length > 0, 'warns')

console.log(failures === 0 ? '\nRESULT: all checks passed' : `\nRESULT: ${failures} check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
