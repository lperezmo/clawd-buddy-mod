// /clawd context: what the band and the sidebar show, as plain text, for a
// screen that gets the command's answer but not the mod's own lines (the
// phone, through remote control). No bars: they do not line up there.

import type { Cache } from './cache'
import type { Compactor } from './compactor'
import type { Lens } from './lens'
import type { Seat } from './model'
import { short, until } from './weather'
import type { Weather } from './weather'

const text = (pieces: { text: string }[]) => pieces.map((p) => p.text).join('')

// The home directory as ~, on either separator; other paths as they are.
export function tilde(path: string, home?: string): string {
  const h = home?.replace(/[\\/]+$/, '')
  if (!h) {
    return path
  }
  if (path === h) {
    return '~'
  }
  const sep = path[h.length]
  return path.startsWith(h) && (sep === '/' || sep === '\\') ? `~${path.slice(h.length)}` : path
}

// Where the session works now and where it was launched, when it is known.
export type Dirs = { cwd: string; started?: string; home?: string }

export function report(o: {
  weather: Weather
  lens: Lens
  cache: Cache
  compactor: Compactor
  now: number
  seat?: Seat
  dirs?: Dirs
}): string {
  const { weather, lens, cache, compactor, now, seat, dirs } = o
  const lines: string[] = []

  if (seat?.isKnown) {
    lines.push(`Model    ${seat.text}`)
  }
  if (dirs?.cwd) {
    lines.push(`Dir      ${tilde(dirs.cwd, dirs.home)}`)
    if (dirs.started && dirs.started !== dirs.cwd) {
      lines.push(`Started  ${tilde(dirs.started, dirs.home)}`)
    }
  }

  const current = weather.current()
  const b = lens.breakdown
  if (b) {
    const word = current ? `${current.icon} ${current.word}, ` : ''
    // against the window auto-compaction measures from, then the model's whole one
    const fill = weather.fill(b.totalTokens, weather.window || b.rawMaxTokens)
    const share = fill.full
      ? `${fill.percent}% of the ${short(fill.window)} auto-compact window, ${fill.full.percent}% of ${short(fill.full.window)}`
      : `${b.percentage}% of ${short(b.rawMaxTokens)}`
    lines.push(`Context  ${word}${share} (${short(b.totalTokens)} used), ${b.model}`)
    for (const row of lens.rows(80, weather.growth())) {
      if (row.key === 'head') {
        continue
      }
      const rest = row.figures ? row.figures.map((f) => f.text.padStart(f.width)).join('') : ` ${text(row.pieces)}`
      lines.push(`  ${row.label}${rest}`)
    }
  } else if (current) {
    const r = current.reading
    lines.push(
      `Context  ${current.icon} ${current.word}, ${r.percent}% of ${short(r.window)} (${short(r.tokens)} used)`,
    )
  } else {
    lines.push('Context  no reading yet; the first reply brings one')
  }

  const left = cache.left(now)
  if (left === null) {
    lines.push(`Cache    no request yet this session (${cache.label} TTL, ${cache.source})`)
  } else {
    const ago = until(now - cache.lastAt)
    lines.push(
      left > 0
        ? `Cache    hot, ${until(left)} left of ${cache.label} (${cache.source}, last request ${ago} ago)`
        : `Cache    cold for ${until(-left)} (${cache.label} TTL, ${cache.source}, last request ${ago} ago)`,
    )
  }

  const windows = weather.windowsLeft(now)
  windows.forEach((w, i) => {
    const resets = now > 0 && !Number.isNaN(w.resetsAt) ? `, resets in ${until(w.resetsAt - now)}` : ''
    lines.push(`${i === 0 ? 'Limits ' : '       '}  ${w.label}: ${w.left}% left${resets}`)
  })
  if (!windows.length) {
    lines.push('Limits   not reported yet')
  }

  lines.push(`Compact  Clawd's auto-compact ${compactor.isOn ? `on, at ${short(compactor.at)}` : 'off'}`)

  return lines.join('\n')
}
