/**
 * Build: esbuild bundles (host + client) + tsc declarations.
 *
 * Resolves the dsh source checkout (DSH_CHECKOUT env or common probes),
 * junctions the client type dependencies into this package's node_modules so
 * tsc can resolve the type-only imports, then runs the checkout's esbuild and
 * typescript through node. The client bundle is emitted as a CJS module
 * wrapped in window.__ModuleLoader__.load({ id, factory }) — the format
 * client-modules serves to the browser.
 *
 * Requires a dsh >= 0.1.5 checkout that has been installed AND built: 0.1.5
 * replaced the client type packages (`dsh-client-runtime` → `dsh-client-store`
 * and friends), and the monorepo git tree carries no `lib/types` output.
 */
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const ROOT = dirname(fileURLToPath(import.meta.url))

// ---- dsh checkout probe -------------------------------------------------
function probeCheckout() {
  if (process.env.DSH_CHECKOUT && existsSync(join(process.env.DSH_CHECKOUT, 'packages'))) {
    return process.env.DSH_CHECKOUT
  }
  const home = process.env.USERPROFILE ?? process.env.HOME ?? ''
  for (const candidate of [
    join(home, 'dsh-harness'),
    join(home, 'dsh'),
    join(home, '.dsh', 'dsh-harness'),
    'C:/Users/86139/Desktop/OC/deepseek-harness-master',
  ]) {
    if (existsSync(join(candidate, 'packages'))) return candidate
  }
  throw new Error('build: cannot locate the dsh checkout (set DSH_CHECKOUT)')
}
const CHECKOUT = probeCheckout()
console.log(`build: checkout = ${CHECKOUT}`)

// ---- resolve tools from the checkout ------------------------------------
function pnpmPkg(name) {
  const pnpm = join(CHECKOUT, 'node_modules', '.pnpm')
  if (!existsSync(pnpm)) return null
  // pnpm encodes scopes as '+': '@types/react' → '@types+react@…'
  const prefix = `${name.replace('/', '+')}@`
  const dirs = readdirSync(pnpm).filter(d => d.startsWith(prefix)).sort()
  return dirs.length === 0 ? null : join(pnpm, dirs[dirs.length - 1], 'node_modules', name)
}
const rootPkg = pkg => {
  const p = join(CHECKOUT, 'node_modules', pkg)
  return existsSync(join(p, 'package.json')) ? p : pnpmPkg(pkg)
}
const esbuildPath = rootPkg('esbuild')
const typescriptPath = rootPkg('typescript')
if (esbuildPath === null) throw new Error('build: esbuild not found in the checkout')
if (typescriptPath === null) throw new Error('build: typescript not found in the checkout')

// ---- junction type dependencies into node_modules ------------------------
function junction(rel, target) {
  const link = join(ROOT, 'node_modules', rel)
  if (existsSync(link)) {
    try { rmSync(link, { recursive: true, force: true }) } catch { /* junction may be busy; keep */ }
  }
  mkdirSync(dirname(link), { recursive: true })
  symlinkSync(resolve(target), link, 'junction')
  console.log(`build: junction node_modules/${rel}`)
}
/**
 * dsh 0.1.5 client type dependencies.
 *
 * 0.1.1 → 0.1.5 removed `@deepseek-ai/dsh-client-runtime` (and `dsh-client-web-react`
 * / `dsh-client-schema-form`) from the ecosystem: the store primitives now live in
 * the seed module `@deepseek-ai/dsh-client-store`.
 *
 * Every package below is consumed as a TYPE-ONLY import by `src/client/**`, so tsc
 * needs its declaration output. The checkout must therefore be INSTALLED AND BUILT
 * (`pnpm install && pnpm build`) — the monorepo ships no `lib/types` in git, and a
 * bare clone fails here with the actionable error below.
 */
const clientPkgs = [
  ['@deepseek-ai/dsh-client-store', 'packages/client/store'],
  ['@deepseek-ai/dsh-client-ui-slots', 'packages/client/ui-slots'],
  ['@deepseek-ai/dsh-client-ui-primitives', 'packages/client/ui-primitives'],
  ['@deepseek-ai/dsh-client-ui-dockkit', 'packages/client/ui-dockkit'],
  ['@deepseek-ai/dsh-client-ui-conversation', 'packages/client/ui-conversation'],
  ['@deepseek-ai/dsh-client-ui-model-selection', 'packages/client/ui-model-selection'],
  ['@deepseek-ai/dsh-session', 'packages/core/session'],
]
for (const [rel, sub] of clientPkgs) {
  const target = join(CHECKOUT, sub)
  if (!existsSync(join(target, 'package.json'))) {
    throw new Error(`build: client dep missing: ${target} — dsh 0.1.5 moved the client type packages (dsh-client-runtime is gone); point DSH_CHECKOUT at a dsh >= 0.1.5 checkout`)
  }
  const types = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')).types
  if (typeof types === 'string' && !existsSync(join(target, types))) {
    throw new Error(`build: ${rel} has no built declarations (${join(target, types)} missing) — run \`pnpm install && pnpm build\` in ${CHECKOUT} first`)
  }
  junction(rel, target)
}
const cordisPath = rootPkg('@deepseek-ai/cordis')
if (cordisPath !== null) junction('@deepseek-ai/cordis', cordisPath)
const reactPath = rootPkg('react')
if (reactPath !== null) junction('react', reactPath)
const reactTypes = pnpmPkg('@types/react') ?? rootPkg('@types/react')
if (reactTypes !== null) junction('@types/react', reactTypes)
const nodeTypes = join(CHECKOUT, 'node_modules', '@types', 'node')
if (existsSync(join(nodeTypes, 'package.json'))) junction('@types/node', nodeTypes)

// ---- esbuild bundles ------------------------------------------------------
const esbuild = require(esbuildPath)
rmSync(join(ROOT, 'lib'), { recursive: true, force: true })
mkdirSync(join(ROOT, 'lib'), { recursive: true })

await esbuild.build({
  entryPoints: [join(ROOT, 'src/index.ts')],
  outfile: join(ROOT, 'lib/index.js'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node22'],
  sourcemap: true,
  external: ['@deepseek-ai/*'],
  logLevel: 'info',
})

await esbuild.build({
  entryPoints: [join(ROOT, 'src/client/index.ts')],
  outfile: join(ROOT, 'lib/client.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  sourcemap: true,
  jsx: 'automatic',
  external: ['@deepseek-ai/*', 'react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'scheduler'],
  banner: {
    js: "window.__ModuleLoader__.load({ id: 'dsh-model-vendor-badge', factory: (require) => { var module = { exports: {} }; var exports = module.exports;",
  },
  footer: {
    js: 'return module.exports; } });',
  },
  logLevel: 'info',
})

// ---- tsc declarations (lib/types) ----------------------------------------
execFileSync(process.execPath, [join(typescriptPath, 'lib/tsc.js'), '-p', join(ROOT, 'tsconfig.json')], {
  stdio: 'inherit',
  cwd: ROOT,
})

console.log('build: complete')
