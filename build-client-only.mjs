/**
 * Client-only rebuild: emit lib/client.js WITHOUT touching lib/index.js or
 * lib/types, and WITHOUT needing a built dsh checkout.
 *
 * Why this exists beside build.mjs:
 *   build.mjs needs a dsh checkout that has been `pnpm install && pnpm build`
 *   (it junctions that checkout's *built* client type packages so tsc can run
 *   the declaration step). Type declarations are irrelevant to esbuild, which
 *   only strips them. So when only client runtime code changed and no checkout
 *   with built declarations is at hand, this rebuilds the served bundle alone.
 *
 * The banner/footer wrapping (the __ModuleLoader__ handoff) and the esbuild
 * options are PARSED OUT OF build.mjs rather than restated, so the two can
 * never drift.
 *
 * Usage:
 *   node build-client-only.mjs --esbuild <path/to/esbuild/>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const argOf = (flag) => {
  const at = process.argv.indexOf(flag)
  return at === -1 ? undefined : process.argv[at + 1]
}
const esbuildDir = argOf('--esbuild')
if (esbuildDir === undefined) {
  console.error('usage: node build-client-only.mjs --esbuild <path/to/esbuild/>')
  process.exit(2)
}
const esbuild = (await import(pathToFileURL(join(resolve(esbuildDir), 'lib', 'main.js')).href)).default
  ?? (await import(pathToFileURL(join(resolve(esbuildDir), 'lib', 'main.js')).href))

// ---- reuse build.mjs's own options and wrapper verbatim ----
const buildSource = readFileSync(join(ROOT, 'build.mjs'), 'utf8')
const pick = (label, pattern) => {
  const found = pattern.exec(buildSource)
  if (found === null) throw new Error(`build-client-only: cannot read the ${label} from build.mjs`)
  return found[1]
}
const jsBanner = pick('client banner', /banner:\s*\{\s*js:\s*("(?:[^"\\]|\\.)*")/)
const jsFooter = pick('client footer', /footer:\s*\{\s*js:\s*('(?:[^'\\]|\\.)*')/)
// eslint-disable-next-line no-eval -- build.mjs literals are plain JS string literals
const banner = { js: eval(jsBanner) }
// eslint-disable-next-line no-eval
const footer = { js: eval(jsFooter) }

const outfile = join(ROOT, 'lib', 'client.js')
await esbuild.build({
  entryPoints: [join(ROOT, 'src/client/index.ts')],
  outfile,
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  sourcemap: true,
  jsx: 'automatic',
  external: ['@deepseek-ai/*', 'react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'scheduler'],
  banner,
  footer,
  logLevel: 'info',
})
const bundle = readFileSync(outfile, 'utf8')
console.log(`build-client-only: wrote ${outfile} (${bundle.length} bytes)`)
if (!bundle.startsWith('window.__ModuleLoader__.load(')) {
  console.error('build-client-only: emitted bundle does NOT open with the __ModuleLoader__ handoff — abort')
  process.exit(1)
}
console.log('build-client-only: __ModuleLoader__ handoff OK')
