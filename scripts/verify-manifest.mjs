#!/usr/bin/env node
/**
 * Manifest assertions for the dsh 0.2.x package format.
 *
 * The format lives in @deepseek-ai/dsh-package-manifest and is read by the
 * profile launcher and the plugin manager. Two of its fields are ENFORCED, not
 * advisory, so a wrong value is a runtime outage rather than a warning:
 *
 *   dsh.bundle.platforms  assertBundlePlatform() rejects the bundle on a Host
 *                         outside the list before composition
 *   engines.dsh           evaluatePluginCompatibility() disables every row of
 *                         the plugin at boot when the range excludes the
 *                         running dsh, and blocks installation
 *
 * (manifestVersion and listedByDefault are declarative: nothing reads them to
 * reject anything today. They are declared so the intent is on record.)
 *
 * This script checks the fields this package owns against the rules the real
 * readers implement, so a hand edit cannot silently break either.
 *
 * usage: node scripts/verify-manifest.mjs
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const MANIFEST = join(ROOT, '..', 'package.json')
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))

let failures = 0
const check = (condition, label, detail) => {
  if (condition) { console.log('  PASS  ' + label); return }
  failures += 1
  console.log('  FAIL  ' + label + (detail === undefined ? '' : ' — ' + detail))
}

const dsh = manifest.dsh ?? {}
const bundle = dsh.bundle ?? {}
const ICON_MEDIA = ['.svg', '.png', '.jpg', '.jpeg', '.webp']
const MAX_ICON_BYTES = 256 * 1024
/** Node platform names assertBundlePlatform() accepts, plus the wsl pseudo-platform. */
const NODE_PLATFORMS = ['aix', 'android', 'darwin', 'freebsd', 'haiku', 'linux', 'openbsd', 'sunos', 'win32', 'cygwin', 'netbsd']

console.log('[1] dsh.manifestVersion')
check(dsh.manifestVersion === 1, 'declares manifestVersion 1', JSON.stringify(dsh.manifestVersion))

console.log('\n[2] dsh.bundle (ENFORCED by assertBundlePlatform)')
const platforms = bundle.platforms
const platformsValid = platforms === undefined || (Array.isArray(platforms) && platforms.length > 0
  && platforms.every((value) => typeof value === 'string' && (value === 'wsl' || NODE_PLATFORMS.includes(value))))
check(platformsValid, 'platforms is a nonempty list of Node platform names or wsl',
  JSON.stringify(platforms))
check(Array.isArray(platforms) && platforms.includes('win32'), 'admits the platform this was written on (win32)')
check(Array.isArray(platforms) && platforms.includes('darwin') && platforms.includes('linux'),
  'admits darwin and linux')
check(typeof bundle.patch === 'string' || Array.isArray(bundle.patch), 'patch is a path or an ordered path list',
  JSON.stringify(bundle.patch))
for (const file of (Array.isArray(bundle.patch) ? bundle.patch : [bundle.patch])) {
  check(typeof file === 'string' && existsSync(join(ROOT, '..', file)), 'patch file exists: ' + file)
}
check(typeof bundle.listedByDefault === 'boolean', 'listedByDefault is an explicit boolean',
  JSON.stringify(bundle.listedByDefault))

console.log('\n[3] engines.dsh (ENFORCED by evaluatePluginCompatibility)')
const range = manifest.engines?.dsh
check(typeof range === 'string' && range.trim() !== '', 'declares a nonempty engines.dsh range', JSON.stringify(range))
// A range that cannot satisfy the oldest dsh this package is written against
// would disable the plugin on exactly the hosts it still supports.
check(typeof range === 'string' && /^>=?\d/u.test(range.trim()),
  'engines.dsh is a plain lower-bound range readers can satisfy', JSON.stringify(range))

console.log('\n[4] icon (read by package-meta.ts)')
const icon = manifest.icon
check(typeof icon === 'string' && icon.trim() !== '', 'declares an icon path', JSON.stringify(icon))
if (typeof icon === 'string') {
  check(!isAbsolute(icon) && !win32.isAbsolute(icon) && !/^[A-Za-z][A-Za-z\d+.-]*:/u.test(icon),
    'icon is a relative file path', icon)
  const root = resolve(ROOT, '..')
  const target = resolve(root, icon)
  const local = relative(root, target)
  check(local !== '..' && !local.startsWith('..' + sep) && !isAbsolute(local),
    'icon stays inside the package directory', local)
  check(ICON_MEDIA.includes(target.slice(target.lastIndexOf('.')).toLowerCase()),
    'icon is SVG, PNG, JPEG, or WebP', target.slice(target.lastIndexOf('.')))
  const withinLimit = existsSync(target) && statSync(target).isFile() && statSync(target).size <= MAX_ICON_BYTES
  check(withinLimit, 'icon exists and is at most 256 KiB',
    existsSync(target) ? String(statSync(target).size) + ' bytes' : 'missing')
}

console.log('\n[5] dsh.client')
check(dsh.client?.platform === 'web', 'client platform is web', JSON.stringify(dsh.client?.platform))
check(Array.isArray(dsh.client?.inject), 'client inject is an array', JSON.stringify(dsh.client?.inject))

console.log(failures === 0 ? '\nRESULT: all checks passed' : '\nRESULT: ' + failures + ' check(s) FAILED')
process.exit(failures === 0 ? 0 : 1)
