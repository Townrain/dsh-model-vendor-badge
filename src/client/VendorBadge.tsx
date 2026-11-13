/**
 * The vendor logo seat: a single small mark showing which provider serves the
 * current model, rendered into `conversation.input.right`, live off the
 * session's ModelDirectory store via useSyncExternalStore. Known providers
 * render their official opencode-dev sprite mark as a clean single-color
 * glyph (the same icons opencode's own UI shows, 16px like its size-4);
 * others get a brand-tile letter fallback. Renders nothing until the host
 * reports a current selection.
 */
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
// dsh 0.1.5 迁移：store 原语（SnapshotStore）改由种子词 dsh-client-store 提供
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ModelDirectoryState } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import { brandOf } from './libIcons.ts'

/**
 * The injected business face. `resolve` hands the seat a *function*, not a
 * store: the slot host caches this face per entry (`sessionInjectCache`), so
 * whatever a one-shot call returns is what the seat sees for its whole life.
 * Resolving lazily — and retrying from the component until the model services
 * answer — is what stops a cold page load from pinning `null` in that cache
 * forever.
 */
export interface VendorBadgeInjected {
  /** Resolves the session's directory store, or null while the model services warm up. Null itself means "never resolvable" (addressed subagent) — no retry. */
  readonly resolve: (() => SnapshotStore<ModelDirectoryState> | null) | null
}

/** Careful store stubs keep the hooks unconditional while nothing renders. */
const NEVER_SUBSCRIBE = (): (() => void) => () => {}
const EMPTY_STATE: ModelDirectoryState = {
  current: null, routable: null, groups: [], failures: [], status: 'idle', error: null,
}
const EMPTY_SNAPSHOT = (): ModelDirectoryState => EMPTY_STATE

const STYLE_TAG_ID = 'dsh-model-vendor-badge/badge.css'
const CSS = [
  // The seat is a bare 16px glyph: no border, no tile, currentColor so the
  // theme's label color owns the tone — matching opencode's provider icons.
  //
  // The 24px box is a HIT AREA, not the glyph: it keeps the hover pill and the
  // pointer target comfortable around a 16px mark. That leaves 4px of empty
  // box on each side of the glyph, which the row's own gap then adds to, so the
  // mark visually floated away from the model name. The negative right margin
  // reclaims exactly that 4px of slack — the box still spans 24px for hit
  // testing, while the space between the drawn glyph and the following text
  // shrinks to the row gap alone. Keep the two numbers in step: if the glyph or
  // the box ever changes size, this margin must change with it.
  '.dsh-mvb-badge{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:none;cursor:default;border-radius:8px;color:var(--dsw-alias-label-secondary,inherit);margin-right:-4px}',
  '.dsh-mvb-badge:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}',
  '.dsh-mvb-badge svg{width:16px;height:16px;display:block}',
  // Fallback tile for providers without an official mark. The 20px tile is also
  // inset 2px inside its 24px box, so it needs the same treatment.
  '.dsh-mvb-tile{width:20px;height:20px;border-radius:5px;display:inline-flex;align-items:center;justify-content:center;flex:none;color:#fff;overflow:hidden}',
  '.dsh-mvb-tile-char{font-size:10px;font-weight:700;line-height:1}',
].join('\n')

/** Inject the seat styles once; the disposer removes the tag on teardown. */
function installStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  if (document.querySelector(`style[data-plugin-css="${STYLE_TAG_ID}"]`) !== null) return () => {}
  const tag = document.createElement('style')
  tag.dataset.plugin = 'dsh-model-vendor-badge'
  tag.dataset.pluginCss = STYLE_TAG_ID
  tag.textContent = CSS
  document.head.appendChild(tag)
  return () => { tag.remove() }
}

const styles = { badge: 'dsh-mvb-badge', tile: 'dsh-mvb-tile', tileChar: 'dsh-mvb-tile-char' }

/** How often the seat re-attempts resolution while the model services warm up. */
const RESOLVE_RETRY_MS = 400
/**
 * Give up after this many attempts (~10s at {@link RESOLVE_RETRY_MS}).
 *
 * The retry exists to bridge the model services warming up, which takes
 * milliseconds. An unbounded loop would instead poll forever whenever
 * `directoryFor` keeps throwing for a reason retrying cannot fix — a session
 * id the directory no longer knows, or a future dsh that renamed the service.
 * Since this seat now always mounts (it asks for its services soft, so a
 * missing service can no longer park the entry), that would be a permanent
 * 400ms timer per open session. Bounded is the only safe shape.
 */
const RESOLVE_MAX_ATTEMPTS = 25

/**
 * The logo mark for one route: the official sprite glyph when known, else a
 * letter tile over the brand color.
 * @param id - the provider route id.
 * @param name - the display name used for the letter fallback.
 * @returns the mark element.
 */
function LogoMark({ id, name }: { id: string; name: string }): ReactNode {
  const { color, paths, viewBox, mark } = brandOf(id)
  if (mark === 'official' && paths !== null) {
    return (
      <svg viewBox={viewBox ?? '0 0 24 24'} role="img" aria-label={name}>
        {paths.map((path, index) => (
          <path
            key={index}
            d={path.d}
            fill={path.fill ?? 'currentColor'}
            fillRule={path.fillRule}
            clipRule={path.clipRule}
            opacity={path.opacity}
          />
        ))}
      </svg>
    )
  }
  const bg = color ?? 'var(--dsw-alias-label-tertiary,rgba(128,128,128,.6))'
  return (
    <span className={`${styles.tile} ${styles.tileChar}`} style={{ background: bg }} aria-hidden>
      {(name.trim().charAt(0) || '?').toUpperCase()}
    </span>
  )
}

/**
 * Render the vendor logo seat; nothing until a host-confirmed selection
 * exists.
 * @param props - the injected directory resolver (or null when never resolvable).
 * @returns the seat element, or null.
 */
export function VendorBadge({ resolve }: VendorBadgeInjected): ReactNode {
  const [directory, setDirectory] = useState<SnapshotStore<ModelDirectoryState> | null>(null)
  // Resolve after mount and retry until the model services answer. On a cold
  // page load `directoryFor` races them and throws; retrying here is what
  // keeps the seat from staying empty for the entry's whole life. Bounded, so
  // a store that can never resolve stops the timers instead of polling forever.
  useEffect(() => {
    if (resolve === null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempts = 0
    const attempt = (): void => {
      const found = resolve()
      if (found !== null) { setDirectory(found); return }
      attempts += 1
      if (attempts >= RESOLVE_MAX_ATTEMPTS) return
      timer = setTimeout(attempt, RESOLVE_RETRY_MS)
    }
    attempt()
    return () => { if (timer !== undefined) clearTimeout(timer) }
  }, [resolve])
  // `subscribe`/`getSnapshot` MUST be handed over as bound wrappers, never as
  // bare methods: an unbound method loses `this` inside the store, the
  // component throws mid-render, and the slot host's per-entry boundary
  // swallows that into "nothing rendered" (no console noise, no DOM node).
  const state = useSyncExternalStore(
    directory === null ? NEVER_SUBSCRIBE : (onChange) => directory.subscribe(onChange),
    directory === null ? EMPTY_SNAPSHOT : () => directory.getSnapshot(),
  )
  const current = state.current
  if (current === null) return null
  const group = state.groups.find(candidate => candidate.id === current.provider)
  const hostName = group?.name ?? current.provider
  const brand = brandOf(current.provider)
  const tooltip = `${brand.label ?? hostName} · ${current.model}`
  return (
    <span
      className={styles.badge}
      title={tooltip}
      data-provider={current.provider}
    >
      <LogoMark id={current.provider} name={hostName} />
    </span>
  )
}

// Style installation rides the plugin fiber so hot reload/unload cleans up.
export { installStyles }