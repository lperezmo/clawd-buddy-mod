// The model the session runs on and how hard it thinks, as the status line
// names them ("Opus 5.5 · medium"). Read off the main loop's own requests
// (`turn.step` carries the model and effort the engine resolved for each),
// seeded at start from `$.session.model()` and moved by a /model switch.

import type { Piece } from './weather'

const FAMILIES = ['opus', 'sonnet', 'haiku', 'fable']
const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)

// claude-opus-5-5 as Opus 5.5, claude-haiku-5-5-20261001[1m] as Haiku 5.5, the
// older claude-3-5-sonnet as Sonnet 3.5; a bare alias (opus) as Opus. Anything
// else is shown as it came.
export function displayName(id: string): string {
  const raw = id.trim()
  const s = raw.toLowerCase().replace(/\[[^\]]*\]$/, '')
  const family = '(' + FAMILIES.join('|') + ')'
  // a minor of one or two digits, never a date
  const v = '(\\d+)(?:-(\\d{1,2}))?(?=$|[-@:.])'
  const named = new RegExp('claude-' + family + '-' + v).exec(s)
  if (named) {
    return `${title(named[1]!)} ${named[3] === undefined ? named[2] : `${named[2]}.${named[3]}`}`
  }
  const older = new RegExp('claude-(\\d+)(?:-(\\d))?-' + family + '(?=$|[-@:.])').exec(s)
  if (older) {
    return `${title(older[3]!)} ${older[2] === undefined ? older[1] : `${older[1]}.${older[2]}`}`
  }
  if (FAMILIES.includes(s)) {
    return title(s)
  }
  return raw
}

export class Seat {
  // the model's id as the engine named it; '' before anything said
  model = ''
  // the effort level, or a number, of the last main-loop request; undefined when unknown
  effort: string | undefined = undefined

  get isKnown(): boolean {
    return this.model !== ''
  }

  get name(): string {
    return this.model ? displayName(this.model) : ''
  }

  // what a request went out with: its model and its effort (none for a model without)
  request(model: string, effort: string | number | undefined): void {
    if (model) this.model = model
    this.effort = effort === undefined ? undefined : typeof effort === 'number' ? `effort ${effort}` : effort
  }

  // a switch names the model before any request does; the effort waits for the next request
  switched(model: string): void {
    if (model && model !== this.model) {
      this.model = model
      this.effort = undefined
    }
  }

  // "Opus 5.5 · medium", or "Opus 5.5" with no effort known
  get text(): string {
    return [this.name, this.effort].filter(Boolean).join(' · ')
  }

  // The head of the band's line, richest first: with the effort, then without.
  forms(): Piece[][] {
    if (!this.isKnown) {
      return []
    }
    const name: Piece = { text: this.name, bold: true }
    return this.effort ? [[name, { text: ` · ${this.effort}`, dim: true }], [name]] : [[name]]
  }
}
