import { expect, mock, test } from 'claude-code/testing'

import { CLONE_TICKS, Clawd, FPS, MOVES, ROWS, tallest } from '../hooks/actor'
import { Cache, TTL_1H, TTL_5M, ttlFromEnv, ttlFromTiming } from '../hooks/cache'
import { Compactor, FLOOR } from '../hooks/compactor'
import { defaultEditor, Files, lineOf } from '../hooks/files'
import { Lens } from '../hooks/lens'
import {
  CELEBRATE,
  CHILL,
  CHILL_DEEP,
  CHILL_FIRST,
  isThanks,
  lean,
  pick,
  RIDES,
  workFor,
  WORK_ACTS,
} from '../hooks/moods'
import type { Work } from '../hooks/moods'
import { displayName, Seat } from '../hooks/model'
import { report, tilde } from '../hooks/report'
import { little } from '../hooks/sidebar'
import { ACTS } from '../hooks/sprites'
import { KEEP_MS, keepStarted } from '../hooks/started'
import { cloneNumber, count, encode, windowArgv, windowScript } from '../hooks/multiply'
import { FABLE, limitsFromHeaders, limitsFromReply, until, Weather } from '../hooks/weather'

const PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 20,
  bodyColumns: 60,
  scroll: { offset: 0, bodyRows: 19 },
  view: {},
}

function decode(cells: string): number[] {
  const bin = atob(cells)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return Array.from(new Uint32Array(bytes.buffer))
}

test('the band draws Clawd standing on the bottom rows', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: PROPS,
  })
  const raster = await ui.find({ key: 'clawd' })
  expect(raster?.type).toBe('Raster')
  expect(raster?.props.columns).toBe(60)
  expect(raster?.props.rows).toBe(17)

  const words = decode(String(raster?.props.cells))
  expect(words.length).toBe(60 * 17 * 3)
  const inked = (row: number) =>
    Array.from({ length: 60 }, (_, c) => words[(row * 60 + c) * 3]).filter((cp) => cp !== 0x20).length
  // standing Clawd is 24 cells wide and fills the last rows, nothing above
  expect(inked(16)).toBeGreaterThan(0)
  expect(inked(0)).toBe(0)
})

test('the desktop band draws Clawd as an SVG of the same pixels', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'desktop',
    component: 'AbovePrompt',
    props: PROPS,
  })
  // an Svg keeps no key of its own
  const svg = await ui.find({ type: 'Svg' })
  expect(svg?.type).toBe('Svg')
  const source = String(svg?.props.source)
  // 60 columns of about 14 CSS pixels: a world 280 sprite pixels wide, three
  // CSS pixels each, sized on the element so the surface cannot stretch it
  expect(source).toContain('viewBox="0 0 280 34"')
  expect(svg?.props.width).toBe(840)
  expect(svg?.props.height).toBe(102)
  expect(source).toContain('shape-rendering="crispEdges"')
  // standing Clawd: orange body and dark eyes, on the bottom row
  expect(source.match(/<path /g)?.length).toBe(2)
  expect(source).toContain('fill="#d97757"')
  expect(source).toContain('fill="#141413"')
  expect(source).toMatch(/M\d+ 33h/)
  expect(source.length).toBeLessThan(131072)
  expect(await ui.find({ key: 'do-chill' })).toBeDefined()
})

test(
  'the desktop size option scales him, and his world still spans the band',
  { options: { desktopSize: '2' } },
  async ($) => {
    const ui = await $.ui.mount({ plugin: 'clawd-buddy', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
    const svg = await ui.find({ type: 'Svg' })
    expect(String(svg?.props.source)).toContain('viewBox="0 0 420 34"')
    expect(svg?.props.width).toBe(840)
    expect(svg?.props.height).toBe(68)
  },
)

test('a short band leaves a row for the buttons', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { ...PROPS, maxRows: 6 },
  })
  expect((await ui.find({ key: 'clawd' }))?.props.rows).toBe(5)
  expect(await ui.find({ key: 'do-chill' })).toBeDefined()
})

test('another mod row beneath shows above Clawd', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>another mod row</Text>
  })
  // a band with no spare row: Clawd gives one up for it
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { ...PROPS, maxRows: 18 },
  })
  // a key does not cross from another plugin's tree; its text does
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('another mod row')
  expect(drawn.indexOf('another mod row')).toBeLessThan(drawn.indexOf('"clawd"'))
  expect((await ui.find({ key: 'clawd' }))?.props.rows).toBe(16)
})

test('a survey keeps the band', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box key="engine" />
  })
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { ...PROPS, hasSurvey: true },
  })
  expect(await ui.find({ key: 'clawd' })).toBeUndefined()
})

test('/clawd knows its moves', async ($) => {
  const run = (args: string) =>
    $.command.run({
      command: 'clawd',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('car')).text).toBe('Clawd is off: car.')
  expect((await run('fly')).text).toContain('Clawd knows the moods: celebrate, lock in, chill')
  expect((await run('chill')).text).toMatch(/^Clawd: [a-zA-Z]+[.]$/)
  expect((await run('lock in')).text).toMatch(/^Clawd: [a-zA-Z]+[.]$/)
  expect((await run('')).text).toBe('Clawd hops.')
})

test('every move plays through and hands Clawd back', () => {
  for (const move of MOVES) {
    const clawd = new Clawd()
    clawd.resize(80)
    // a stroll to a spot a few cells off is skipped, so walk somewhere far
    clawd.request(move, move === 'walk' ? 70 : undefined)
    clawd.step()
    expect(clawd.play?.move).toBe(move)
    // the open-ended floats run until something happens
    if (move === 'space' || move === 'pool') {
      for (let t = 0; t < 60; t++) clawd.step()
      clawd.wake()
    }
    let ticks = 0
    while (clawd.play && ticks < 2000) {
      clawd.step()
      ticks++
    }
    expect(clawd.play).toBeNull()
  }
})

test('from a wall Clawd rides away from it, and strolls back out after', () => {
  const left = new Clawd()
  left.resize(200)
  left.center = 12
  left.request('car')
  left.step()
  expect(left.play?.move).toBe('car')
  expect(left.facing).toBe(1)

  const right = new Clawd()
  right.resize(200)
  right.center = 188
  right.request('bike')
  right.step()
  expect(right.facing).toBe(-1)

  // a kite stays put; when it ends against the wall he walks back toward the middle
  const parked = new Clawd()
  parked.resize(200)
  parked.center = 12
  parked.request('kite')
  let ticks = 0
  while (parked.play?.move !== 'walk' && ticks < 2000) {
    parked.step()
    ticks++
  }
  expect(parked.play?.move).toBe('walk')
  expect(parked.facing).toBe(1)
})

test('a ride runs on while a stroll gives way', () => {
  const clawd = new Clawd()
  clawd.resize(80)
  clawd.request('car')
  clawd.step()
  clawd.request('kite')
  for (let t = 0; t < 5; t++) clawd.step()
  expect(clawd.play?.move).toBe('car')
  expect(clawd.pending?.move).toBe('kite')
})

const text = (pieces: { text: string }[]) => pieces.map((p) => p.text).join('')

test('the weather line reads the context and what is left of each limit', () => {
  const weather = new Weather()
  expect(weather.isEmpty).toBe(true)
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record({ tokens: 20_000, window: 200_000 }, [])
  weather.record({ tokens: 36_000, window: 200_000, percent: 18 }, [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: 23.5, resetsAt: '2026-10-07T16:00:00Z' },
    { kind: 'spend_limit', percentUsed: 50 },
  ])
  const wide = weather.line(160, now)
  expect(text(wide.left)).toBe('☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k')
  expect(text(wide.right)).toBe('5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h')
  // a narrow band keeps the forecast and the percentages
  const narrow = weather.line(47, now)
  expect(text(narrow.left)).toBe('☀  Clear  18% ctx')
  expect(text(narrow.right)).toBe('5h 93% left   week 77% left')
})

test('as the band narrows the token counts outlast the meters and reset times', () => {
  const weather = new Weather()
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record({ tokens: 20_000, window: 200_000 }, [])
  weather.record({ tokens: 36_000, window: 200_000, percent: 18 }, [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: 23.5, resetsAt: '2026-10-07T16:00:00Z' },
  ])
  const steps = [160, 100, 90, 72, 54, 47, 40].map((columns) => {
    const { left, right } = weather.line(columns, now)
    return `${text(left)} | ${text(right)}`
  })
  expect(steps).toEqual([
    '☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left',
    '☀  Clear  18% (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left',
    '☀  Clear  18% (36k/200k) | 5h 93% left   week 77% left',
    '☀  Clear  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
  ])
})

test('the countdown reads in days, hours or minutes', () => {
  expect(until(45 * 60_000)).toBe('45m')
  expect(until((2 * 60 + 10) * 60_000)).toBe('2h 10m')
  expect(until((3 * 24 + 4) * 3_600_000)).toBe('3d 4h')
})

const BREAKDOWN = {
  categories: [
    { name: 'System prompt', tokens: 4_200, color: 'promptBorder', kind: 'used' },
    { name: 'System tools', tokens: 36_600, color: 'inactive', kind: 'used' },
    { name: 'MCP tools', tokens: 9_000, color: 'cyan', kind: 'deferred' },
    { name: 'Messages', tokens: 100_000, color: 'purple', kind: 'used' },
    { name: 'Autocompact buffer', tokens: 33_000, color: 'inactive', kind: 'buffer' },
    { name: 'Free space', tokens: 826_200, color: 'inactive', kind: 'free' },
  ],
  totalTokens: 140_800,
  rawMaxTokens: 1_000_000,
  percentage: 14,
  model: 'claude-opus-5-6',
  autoCompactThreshold: 967_000,
}

test('the context bar spans its width and the open view lists each category', () => {
  const lens = new Lens()
  lens.set(BREAKDOWN, false)
  for (const width of [10, 37, 100]) {
    expect(text(lens.bar(width)).length).toBe(width)
  }
  expect(lens.summary()).toBe(' 14% · 140.8k / 1M')
  const rows = lens.rows(100, { last: 6_000, average: 5_000, turns: 3 })
  const keys = rows.map((r) => r.key)
  expect(keys).toContain('cat-Messages')
  // deferred tool schemas sit outside the window
  expect(keys).not.toContain('cat-MCP tools')
  expect(text(rows.find((r) => r.key === 'headroom')!.pieces)).toBe('99+ turns at that rate, 826.2k left')
  expect(text(rows.find((r) => r.key === 'counted')!.pieces)).toBe('locally, as an estimate')
})

test('/clawd hide tucks him away and keeps the buttons to bring him back', async ($, on) => {
  mock.store(on)
  const run = (args: string) =>
    $.command.run({
      command: 'clawd',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('hide')).text).toContain('tucked away')
  const mount = () => $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  let ui = await mount()
  expect(await ui.find({ key: 'clawd' })).toBeUndefined()
  expect(await ui.find({ key: 'do-chill' })).toBeUndefined()
  expect((await ui.find({ key: 'clawd-toggle' }))?.props.label).toBe('show clawd')
  await ui.press({ key: 'clawd-toggle' })
  ui = await mount()
  expect(await ui.find({ key: 'clawd' })).toBeDefined()
})

test('the reload button runs /reload-plugins', async ($, on) => {
  const ran: string[] = []
  on('command.run', ($, e) => {
    ran.push(e.command)
    return { text: '' }
  })
  const ui = await $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  await ui.press({ key: 'reload-plugins' })
  expect(ran).toContain('reload-plugins')
})

test('the cache counts down from the last request and goes cold', () => {
  const cache = new Cache()
  cache.ttl = 60 * 60_000
  const now = Date.parse('2026-10-04T12:00:00Z')
  expect(cache.pieces(now)).toEqual([])
  cache.lastAt = now - 18 * 60_000
  expect(text(cache.pieces(now))).toBe('cache 42m')
  expect(cache.color(now)).toBe('green')
  cache.lastAt = now - 45 * 60_000
  expect(cache.color(now)).toBe('yellow')
  cache.lastAt = now - 61 * 60_000
  expect(text(cache.pieces(now))).toBe('cache cold')
})

test('/clawd context reads the band out as text', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const weather = new Weather()
  const lens = new Lens()
  const cache = new Cache()
  const compactor = new Compactor()
  cache.ttl = 60 * 60_000
  expect(report({ weather, lens, cache, compactor, now })).toBe(
    [
      'Context  no reading yet; the first reply brings one',
      'Cache    no request yet this session (1h TTL, from the environment)',
      'Limits   not reported yet',
      "Compact  Clawd's auto-compact off",
    ].join('\n'),
  )

  weather.record({ tokens: 134_800, window: 1_000_000 }, [])
  weather.record({ tokens: 140_800, window: 1_000_000, percent: 14 }, [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: 23.5, resetsAt: '2026-10-07T16:00:00Z' },
  ])
  lens.set(BREAKDOWN, false)
  cache.lastAt = now - 18 * 60_000
  compactor.isOn = true
  const out = report({ weather, lens, cache, compactor, now })
  expect(out).toContain('Context  ☀ Clear, 14% of 1M (140.8k used), claude-opus-5-6')
  expect(out).toContain('  messages               100k  10%')
  expect(out).not.toContain('mcp tools')
  expect(out).toContain('  headroom             ')
  expect(out).toContain('Cache    hot, 42m left of 1h (from the environment, last request 18m ago)')
  expect(out).toContain('Limits   5h: 93% left, resets in 2h 10m')
  expect(out).toContain('         week: 77% left, resets in 3d 4h')
  expect(out).toContain("Compact  Clawd's auto-compact on, at 500k")
  // no bars: they do not line up on the phone
  expect(out).not.toMatch(/[█░▒━]/)

  cache.lastAt = now - 70 * 60_000
  expect(report({ weather, lens, cache, compactor, now })).toContain(
    'Cache    cold for 10m (1h TTL, from the environment, last request 1h 10m ago)',
  )
})

test('the cache TTL: environment, then request timing, then the plan', () => {
  expect(ttlFromEnv('1h', undefined, undefined)).toBe(TTL_1H)
  expect(ttlFromEnv(undefined, '1', '1')).toBe(TTL_5M)
  expect(ttlFromEnv(undefined, undefined, 'true')).toBe(TTL_1H)
  expect(ttlFromEnv(undefined, '0', undefined)).toBeNull()

  const cache = new Cache()
  // an API key: no rate-limit windows
  expect(cache.label).toBe('5m')
  // a subscription within its limits: Claude Code picks 1 hour
  cache.limits = [{ kind: 'five_hour', percentUsed: 40 }]
  expect(cache.label).toBe('1h')
  expect(cache.source).toBe('subscription default')
  cache.limits = [{ kind: 'five_hour', percentUsed: 100 }]
  expect(cache.label).toBe('5m')

  const read = { input_tokens: 10, cache_read_input_tokens: 50_000, cache_creation_input_tokens: 500 }
  const wrote = { input_tokens: 10, cache_read_input_tokens: 500, cache_creation_input_tokens: 50_000 }
  expect(ttlFromTiming(20 * 60_000, read, false)).toBe(TTL_1H)
  expect(ttlFromTiming(20 * 60_000, wrote, false)).toBe(TTL_5M)
  expect(ttlFromTiming(20 * 60_000, wrote, true)).toBeNull()
  expect(ttlFromTiming(3 * 60_000, read, false)).toBeNull()
  cache.timedTtl = TTL_1H
  expect(cache.label).toBe('1h')
  cache.envTtl = TTL_5M
  expect(cache.label).toBe('5m')
})

test('the limits outlast a measure without them, and read full once reset', () => {
  const weather = new Weather()
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record(undefined, [
    { kind: 'five_hour', percentUsed: 30, resetsAt: '2026-10-04T13:00:00Z' },
    { kind: 'seven_day', percentUsed: 50, resetsAt: '2026-10-07T16:00:00Z' },
  ])
  weather.record({ tokens: 1000, window: 200_000 }, [])
  weather.record(undefined, [{ kind: 'seven_day', percentUsed: 51, resetsAt: '2026-10-07T16:00:00Z' }])
  expect(weather.windowsLeft(now).map((w) => `${w.label} ${w.left}`)).toEqual(['5h 70', 'week 49'])
  const later = Date.parse('2026-10-04T13:05:00Z')
  expect(weather.windowsLeft(later)[0]).toMatchObject({ label: '5h', left: 100 })
})

const FABLE_HEADERS = {
  'anthropic-ratelimit-unified-7d_oi-utilization': '0.11',
  'anthropic-ratelimit-unified-7d_oi-reset': '1794740400',
  'anthropic-ratelimit-unified-7d_oi-status': 'allowed',
}

const USED = 'anthropic-ratelimit-unified-7d_oi-utilization'
const RESET = 'anthropic-ratelimit-unified-7d_oi-reset'

test("the Fable limit reads off a reply's rate-limit headers, and nothing else does", () => {
  expect(limitsFromHeaders(FABLE_HEADERS)).toEqual([
    { kind: FABLE, percentUsed: 11, resetsAt: '2026-11-15T11:00:00.000Z' },
  ])
  expect(limitsFromHeaders({ [USED]: ' 0.4567 ', [RESET]: '1794740400' })).toEqual([
    { kind: FABLE, percentUsed: 45.7, resetsAt: '2026-11-15T11:00:00.000Z' },
  ])
  // another model, an API key, an error: no headers, no reading
  expect(limitsFromHeaders({})).toEqual([])
  expect(limitsFromHeaders({ 'anthropic-ratelimit-unified-7d-utilization': '0.4', [RESET]: '1794740400' })).toEqual([])
  // only plain decimals
  for (const used of ['', 'lots', 'NaN', 'Infinity', '0x1', '1e-1', '-0.2', '.5']) {
    expect(limitsFromHeaders({ [USED]: used, [RESET]: '1794740400' })).toEqual([])
  }
  for (const reset of ['0x6af9d5f0', '1.79474e9', '1e3']) {
    expect(limitsFromHeaders({ [USED]: '0.11', [RESET]: reset })).toEqual([])
  }
  // both are needed: a reading with no reset would never expire
  expect(limitsFromHeaders({ [USED]: '0.4' })).toEqual([])
  expect(limitsFromHeaders({ [USED]: '0.4', [RESET]: 'soon' })).toEqual([])
  expect(limitsFromHeaders({ [USED]: '0.4', [RESET]: '0' })).toEqual([])
  expect(limitsFromHeaders({ [RESET]: '1794740400' })).toEqual([])
  // the reset is in seconds: one in milliseconds is no time at all, not the year 58843
  expect(limitsFromHeaders({ [USED]: '0.4', [RESET]: '1794740400000' })).toEqual([])
  // past the window reads 100 used, never more
  expect(limitsFromHeaders({ [USED]: '1.3', [RESET]: '1794740400' })[0]?.percentUsed).toBe(100)
  // never throws, whatever it is handed
  for (const odd of [null, undefined, 'headers', 7, [], { [USED]: 0.11, [RESET]: 1794740400 }]) {
    expect(limitsFromHeaders(odd)).toEqual([])
  }
  const throwing = {
    get [USED]() {
      throw new Error('no')
    },
  }
  expect(limitsFromHeaders(throwing)).toEqual([])
})

test("only a model request's reply gives the Fable reading, wrapped or bare", () => {
  const url = 'https://api.anthropic.com/v1/messages'
  const reading = [{ kind: FABLE, percentUsed: 11, resetsAt: '2026-11-15T11:00:00.000Z' }]
  // as an engine request resolves, and as a bare response
  expect(limitsFromReply(url, { value: { status: 200, ok: true, headers: FABLE_HEADERS, isStreaming: true } })).toEqual(
    reading,
  )
  expect(limitsFromReply(url, { status: 200, headers: FABLE_HEADERS })).toEqual(reading)
  // a query string, or a gateway on another host
  expect(limitsFromReply(`${url}?beta=true`, { value: { headers: FABLE_HEADERS } })).toEqual(reading)
  expect(limitsFromReply('https://gateway.example/anthropic/v1/messages', { headers: FABLE_HEADERS })).toEqual(reading)
  // a denied request, nothing at all, not a response
  expect(limitsFromReply(url, { deny: 'blocked by a mod' })).toEqual([])
  for (const odd of [null, undefined, 'a reply', 7, { value: null }, { value: { headers: 'x' } }, { headers: null }]) {
    expect(limitsFromReply(url, odd)).toEqual([])
  }
  // any other request through the hook, however its headers read
  for (const other of [
    'https://api.anthropic.com/v1/messages/count_tokens',
    'https://api.anthropic.com/v1/models',
    'https://example.com/?next=/v1/messages',
    '',
  ]) {
    expect(limitsFromReply(other, { value: { headers: FABLE_HEADERS } })).toEqual([])
  }
  expect(limitsFromReply(undefined as unknown as string, { headers: FABLE_HEADERS })).toEqual([])
  // header values that are not strings
  expect(limitsFromReply(url, { value: { headers: { [USED]: 0.11, [RESET]: 1794740400 } } })).toEqual([])
  expect(limitsFromReply(url, { headers: { [USED]: ['0.11'], [RESET]: { at: 1 } } })).toEqual([])
})

// A weather line with the two host windows and, unless `isFable` is false, the Fable one.
const threeWindows = (used: [number, number, number], isFable = true) => {
  const weather = new Weather()
  weather.record({ tokens: 20_000, window: 200_000 }, [])
  weather.record({ tokens: 36_000, window: 200_000, percent: 18 }, [
    { kind: 'five_hour', percentUsed: used[0], resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: used[1], resetsAt: '2026-10-07T16:00:00Z' },
  ])
  if (isFable) {
    weather.record(undefined, [{ kind: FABLE, percentUsed: used[2], resetsAt: '2026-10-08T09:00:00Z' }])
  }
  return weather
}
const LEAD = [{ text: 'cache ', dim: true }, { text: '42m' }]

test('the Fable limit shows third on the line, and goes first on the narrowest', () => {
  const weather = threeWindows([7, 23.5, 11])
  const now = Date.parse('2026-10-04T12:00:00Z')
  const steps = [200, 140, 110, 100, 72, 64, 57, 47, 40].map((columns) => {
    const { left, right } = weather.line(columns, now)
    expect(text(left).length + text(right).length + 3).toBeLessThanOrEqual(columns)
    return `${text(left)} | ${text(right)}`
  })
  expect(steps).toEqual([
    '☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h   fable ━━━━━━━━ 89% left ↻ 3d 21h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h   fable ━━━━━━━━ 89% left ↻ 3d 21h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left   fable ━━━━━━━━ 89% left',
    '☀  Clear  18% (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left   fable ━━━━━━━━ 89% left',
    '☀  Clear  18% (36k/200k) | 5h 93% left   week 77% left   fable 89% left',
    '☀  Clear  18% ctx | 5h 93% left   week 77% left   fable 89% left',
    '☀  18% ctx | 5h 93% left   week 77% left   fable 89% left',
    // narrower, `left` is said once, after the last window
    '☀  18% ctx | 5h 93%   week 77%   fable 89% left',
    // narrowest, the Fable window goes: the line two windows have always had
    '☀  18% ctx | 5h 93% left   week 77% left',
  ])
})

test('with the cache countdown and full windows every layout of three fits its width', () => {
  const weather = threeWindows([0, 0, 0])
  const now = Date.parse('2026-10-04T12:00:00Z')
  const seen: string[] = []
  for (let columns = 200; columns >= 54; columns--) {
    const { left, right } = weather.line(columns, now, LEAD)
    expect(text(left).length + text(right).length + 3).toBeLessThanOrEqual(columns)
    const step = `${text(left)} | ${text(right)}`
    if (seen.at(-1) !== step) {
      seen.push(step)
    }
  }
  expect(seen).toEqual([
    '☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k | cache 42m   5h ━━━━━━━━ 100% left ↻ 2h 10m   week ━━━━━━━━ 100% left ↻ 3d 4h   fable ━━━━━━━━ 100% left ↻ 3d 21h',
    '☀  Clear  18% of ctx (36k/200k) | cache 42m   5h ━━━━━━━━ 100% left ↻ 2h 10m   week ━━━━━━━━ 100% left ↻ 3d 4h   fable ━━━━━━━━ 100% left ↻ 3d 21h',
    '☀  Clear  18% of ctx (36k/200k) | cache 42m   5h ━━━━━━━━ 100% left   week ━━━━━━━━ 100% left   fable ━━━━━━━━ 100% left',
    '☀  Clear  18% (36k/200k) | cache 42m   5h ━━━━━━━━ 100% left   week ━━━━━━━━ 100% left   fable ━━━━━━━━ 100% left',
    '☀  Clear  18% (36k/200k) | cache 42m   5h 100% left   week 100% left   fable 100% left',
    '☀  Clear  18% ctx | cache 42m   5h 100% left   week 100% left   fable 100% left',
    '☀  18% ctx | cache 42m   5h 100% left   week 100% left   fable 100% left',
    '☀  18% ctx | cache 42m   5h 100%   week 100%   fable 100% left',
    '☀  18% ctx | cache 42m   5h 100% left   week 100% left',
  ])
})

test('once the forecast word goes it stays gone as the band narrows', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  for (const weather of [threeWindows([7, 23.5, 11]), threeWindows([0, 0, 0]), threeWindows([7, 23.5, 0], false)]) {
    for (const lead of [[], LEAD]) {
      let isGone = false
      for (let columns = 200; columns >= 20; columns--) {
        const hasWord = text(weather.line(columns, now, lead).left).includes('Clear')
        expect(isGone && hasWord).toBe(false)
        isGone ||= !hasWord
      }
      expect(isGone).toBe(true)
    }
  }
})

test('where two windows fit, three still do: the Fable window gives way', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const two = threeWindows([7, 23.5, 11], false)
  const three = threeWindows([7, 23.5, 11])
  // the narrowest the two windows fit: 40 columns, and 52 after `cache 42m`
  for (const [lead, columns] of [
    [[], 40],
    [LEAD, 52],
  ] as const) {
    const pair = two.line(columns, now, [...lead])
    expect(text(pair.left).length + text(pair.right).length + 3).toBe(columns)
    expect(three.line(columns, now, [...lead])).toEqual(pair)
  }
  // and narrower still, three windows end on the line two do
  expect(three.line(30, now)).toEqual(two.line(30, now))
  expect(three.line(30, now, LEAD)).toEqual(two.line(30, now, LEAD))
})

test('with no Fable reading two windows narrow just as before', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const weather = threeWindows([7, 23.5, 11], false)
  const steps = [160, 100, 90, 72, 54, 47, 40, 39, 35, 20].map((columns) => {
    const { left, right } = weather.line(columns, now)
    return `${text(left)} | ${text(right)}`
  })
  expect(steps).toEqual([
    '☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    '☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left',
    '☀  Clear  18% (36k/200k) | 5h ━━━━━━━━ 93% left   week ━━━━━━━━ 77% left',
    '☀  Clear  18% (36k/200k) | 5h 93% left   week 77% left',
    '☀  Clear  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
    // too narrow for anything: the last layout, `left` on each, as it always was
    '☀  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
  ])
  expect(text(weather.line(52, now, LEAD).right)).toBe('cache 42m   5h 93% left   week 77% left')
})

test('the Fable reading outlasts replies that report only the host windows', () => {
  const weather = new Weather()
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record(undefined, limitsFromHeaders(FABLE_HEADERS))
  weather.record({ tokens: 1000, window: 200_000 }, [
    { kind: 'five_hour', percentUsed: 30 },
    { kind: 'seven_day', percentUsed: 50 },
  ])
  // a reply from another model: no headers, nothing changes
  weather.record(undefined, limitsFromHeaders({}))
  expect(weather.windowsLeft(now).map((w) => `${w.label} ${w.left}`)).toEqual(['5h 70', 'week 50', 'fable 89'])
})

test('/clawd context lists the Fable limit after the week', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const weather = new Weather()
  weather.record({ tokens: 140_800, window: 1_000_000, percent: 14 }, [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: 23.5, resetsAt: '2026-10-07T16:00:00Z' },
  ])
  weather.record(undefined, [{ kind: FABLE, percentUsed: 11, resetsAt: '2026-10-08T09:00:00Z' }])
  const out = report({ weather, lens: new Lens(), cache: new Cache(), compactor: new Compactor(), now })
  expect(out).toContain(
    [
      'Limits   5h: 93% left, resets in 2h 10m',
      '         week: 77% left, resets in 3d 4h',
      '         fable: 89% left, resets in 3d 21h',
    ].join('\n'),
  )
})

test("the cache's guess at the plan never reads the Fable limit", async ($, on) => {
  mock.clock(on)
  on('session.measure', ($, e) => ({ changed: e.changed }))
  const context = { window: 200_000 }
  const clawdContext = async () =>
    (
      await $.command.run({
        command: 'clawd',
        args: 'context',
        origin: { kind: 'composer' },
        presentation: { isFullscreen: false, columns: 80 },
      })
    ).text
  // a subscription within its host windows, the Fable limit spent: still 1 hour
  await $.session.measure({
    context,
    rateLimits: [
      { kind: 'five_hour', percentUsed: 40 },
      { kind: FABLE, percentUsed: 100 },
    ] as Parameters<typeof $.session.measure>[0]['rateLimits'],
    changed: ['rateLimits'],
  })
  const out = await clawdContext()
  expect(out).toContain('fable: 0% left')
  expect(out).toContain('(1h TTL, subscription default)')
})

test('the cache leads the right half of the weather line', () => {
  const weather = new Weather()
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record({ tokens: 36_000, window: 200_000 }, [{ kind: 'five_hour', percentUsed: 7 }])
  const right = weather.line(160, now, [{ text: 'cache ' }, { text: '42m' }]).right
  expect(text(right)).toBe('cache 42m   5h ━━━━━━━━ 93% left')
})

test('the sidebar button opens the pane and takes the lines off the band', async ($, on) => {
  mock.store(on)
  const opened: string[] = []
  on('ui.open', ($, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true as const } }
  })
  const mount = () => $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  const ui = await mount()
  expect((await ui.find({ key: 'sidebar-toggle' }))?.props.label).toBe('sidebar')
  await ui.press({ key: 'sidebar-toggle' })
  expect(opened).toContain('clawd-buddy')
  const band = await mount()
  expect((await band.find({ key: 'sidebar-toggle' }))?.props.label).toBe('close sidebar')
  expect(await band.find({ key: 'clawd' })).toBeDefined()
})

test('the sidebar draws its sections', async ($) => {
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'clawd-buddy',
    props: {
      title: 'clawd-buddy',
      isFocused: false,
      bodyColumns: 50,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  })
  // no figures yet in a test: it waits, and the cache waits for a request
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain("Waiting for Claude's first answer.")
  expect(drawn).toContain('Prompt cache')
  expect(await ui.find({ key: 'cache' })).toBeDefined()
  expect(await ui.find({ key: 'actions' })).toBeDefined()
})

test("on desktop the sidebar's size slider resizes Clawd in the band", async ($, on) => {
  mock.store(on)
  const pane = {
    plugin: 'clawd-buddy',
    component: 'Pane',
    requestId: 'clawd-buddy',
    props: {
      title: 'clawd-buddy',
      isFocused: false,
      bodyColumns: 50,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  } as const
  // only where he is an SVG
  const terminal = await $.ui.mount({ ...pane, surface: 'terminal' })
  expect(await terminal.find({ key: 'size-slider' })).toBeUndefined()

  const sidebar = await $.ui.mount({ ...pane, surface: 'desktop' })
  expect(await sidebar.find({ key: 'size-slider' })).toBeDefined()
  await sidebar.press({ key: 'size-num-4' })

  const band = await $.ui.mount({ plugin: 'clawd-buddy', surface: 'desktop', component: 'AbovePrompt', props: PROPS })
  const svg = await band.find({ type: 'Svg' })
  // four CSS pixels a sprite pixel: 136 tall, and the world still spans the band
  expect(svg?.props.height).toBe(136)
  expect(svg?.props.width).toBe(840)
})

test('the auto-compact slider runs 300k to 900k by 100k and never goes under 200k', () => {
  const c = new Compactor()
  expect(c.stops(1_000_000)).toEqual([300_000, 400_000, 500_000, 600_000, 700_000, 800_000, 900_000])
  // a smaller window caps the slider; one under 300k has none
  expect(c.stops(450_000)).toEqual([300_000, 400_000])
  expect(c.stops(200_000)).toEqual([])
  c.set(10_000)
  expect(c.at).toBe(FLOOR)
  // an old 50k-step setting lands on the nearest stop
  c.restore({ on: true, at: 640_000 })
  expect(c.at).toBe(600_000)
  expect(c.isDue(590_000)).toBe(false)
  expect(c.isDue(610_000)).toBe(true)
  expect(little(300_000)).toBe('³⁰⁰ᵏ')
  expect(little(900_000)).toBe('⁹⁰⁰ᵏ')
})

test('compact asks for a second press, then compacts', async ($, on) => {
  mock.clock(on)
  let compacted = 0
  on('session.compact', () => {
    compacted++
    // a stand-in compaction may not empty the conversation; skipping still counts the ask
    return { skip: 'stand-in' }
  })
  const mount = () => $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  const ui = await mount()
  await ui.press({ key: 'compact' })
  expect(compacted).toBe(0)
  expect((await (await mount()).find({ key: 'compact' }))?.props.label).toBe('press again to compact')
  await (await mount()).press({ key: 'compact' })
  expect(compacted).toBe(1)
})

test('clear asks for a second press, then runs /clear; /clawd clear never clears unasked', async ($, on) => {
  const time = mock.clock(on)
  const ran: string[] = []
  on('command.run', { command: 'clear' }, ($, e) => {
    ran.push(e.command)
    return { text: '' }
  })
  const mount = () => $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  await (await mount()).press({ key: 'clear' })
  expect(ran).toEqual([])
  expect((await (await mount()).find({ key: 'clear' }))?.props.label).toBe('press again to clear')
  await (await mount()).press({ key: 'clear' })
  expect(ran).toEqual(['clear'])

  // the test host has no dialog to ask in, which must leave the conversation alone
  const run = (args: string) =>
    $.command.run({
      command: 'clawd',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 100 },
    })
  expect((await run('clear')).text).toBe('No one to ask here, so nothing was cleared.')
  await time.advance(100)
  expect(ran).toEqual(['clear'])
})

test('files keep the line Claude left them at, newest first', () => {
  const files = new Files()
  files.cwd = 'D:/repo'
  files.touch('D:/repo/hooks/a.ts', 'read', 40)
  files.touch('D:/repo/b.ts', 'write')
  files.touch('D:/repo/hooks/a.ts', 'edit', 12)
  files.touch('D:/repo/hooks/a.ts', 'edit', 30)
  // a read after an edit keeps the edit's place and line
  files.touch('D:/repo/hooks/a.ts', 'read', 1)
  expect(files.touches.map((t) => files.name(t))).toEqual(['a.ts', 'b.ts'])
  expect(files.label(files.touches[0]!, 60)).toBe('✎ a.ts  hooks/  :30 ×2')
  expect(files.label(files.touches[1]!, 60)).toBe('+ b.ts  :1')
  expect(files.lastChanged?.line).toBe(30)
  expect(files.argv(files.touches[0]!)).toEqual(['code', '-g', 'D:/repo/hooks/a.ts:30'])
  // only a plain full path goes on the editor's command line
  const at = (path: string) => files.canOpen({ path, kind: 'edit', line: 1, edits: 1 })
  expect(['D:/repo/a.ts', 'C:\\repo\\a.ts', '/home/me/a & b.ts', '\\\\server\\share\\a.ts'].map(at)).toEqual([
    true,
    true,
    true,
    true,
  ])
  expect(['--wait', '-g', 'a.ts', '../a.ts', '/tmp/a"b.ts', '/tmp/a\nb.ts'].map(at)).toEqual([
    false,
    false,
    false,
    false,
    false,
    false,
  ])
  expect(lineOf('one\ntwo\nthree\n', 'three')).toBe(3)
  expect(lineOf('one\n', 'missing')).toBe(1)
})

test('the editor: $VISUAL, then $EDITOR, when it opens path:line; else VS Code', () => {
  expect(defaultEditor(undefined, undefined)).toEqual(['code', '-g'])
  expect(defaultEditor('zed', 'vim')).toEqual(['zed'])
  expect(defaultEditor('vim', 'cursor --wait')).toEqual(['cursor', '-g'])
  expect(defaultEditor('C:\\Tools\\Code.exe', undefined)).toEqual(['C:\\Tools\\Code.exe', '-g'])
  expect(defaultEditor('/usr/bin/subl')).toEqual(['/usr/bin/subl'])
  // a terminal editor has no terminal to draw in
  expect(defaultEditor('nvim', 'nano')).toEqual(['code', '-g'])
})

test('an edit puts the file on the band, and pressing it opens the editor at the line', async ($, on) => {
  const ran: string[][] = []
  on('env.get', () => ({ value: undefined }))
  on('tool.call', () => ({ ref: 1, result: {}, text: 'ok' }))
  on('fs.read', () => ({ value: 'import x\n\nconst changed = 1\n' }))
  on('process.run', ($, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.tool.call({ tool: 'Edit', file_path: 'D:/repo/src/app.ts', old_string: 'x', new_string: 'const changed = 1' })
  const ui = await $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  expect((await ui.find({ key: 'open-last' }))?.props.label).toBe('open app.ts')
  await ui.press({ key: 'open-last' })
  expect(ran.filter((argv) => argv[0] === 'code')).toEqual([['code', '-g', 'D:/repo/src/app.ts:3']])
})

test('git marks each touched file under the repository', () => {
  const files = new Files()
  files.root = 'D:/repo'
  files.setStatus(' M hooks/a.ts\n?? notes.md\nR  old.ts -> new.ts\n')
  files.touch('D:/repo/hooks/a.ts', 'edit', 3)
  files.touch('D:/repo/notes.md', 'write')
  files.touch('D:/repo/new.ts', 'edit', 1)
  files.touch('D:/repo/clean.ts', 'read', 1)
  expect(files.touches.map((t) => files.mark(t))).toEqual(['', 'A', 'U', 'M'])
})

test('follow opens each file Claude changes, and only those', async ($, on) => {
  mock.store(on)
  const ran: string[][] = []
  on('env.get', () => ({ value: undefined }))
  on('tool.call', () => ({ ref: 1, result: {}, text: 'ok' }))
  on('fs.read', () => ({ value: 'a\nb\n' }))
  on('process.run', ($, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  const run = (args: string) =>
    $.command.run({
      command: 'clawd',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('follow')).text).toContain('Following')
  await $.tool.call({ tool: 'Read', file_path: 'D:/repo/x.ts' })
  await $.tool.call({ tool: 'Edit', file_path: 'D:/repo/y.ts', old_string: 'a', new_string: 'b' })
  expect(ran.filter((argv) => argv[0] === 'code')).toEqual([['code', '-g', 'D:/repo/y.ts:2']])
})

// --- moods -------------------------------------------------------------------

// the same numbers every run
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

// Steps until a new play starts (or `limit` ticks pass); returns its name.
function nextPlay(clawd: Clawd, limit = FPS * 400): string | undefined {
  const was = clawd.play
  for (let t = 0; t < limit; t++) {
    clawd.step()
    if (clawd.play && clawd.play !== was) return clawd.play.move
  }
  return undefined
}

function runOut(clawd: Clawd, limit = FPS * 60) {
  for (let t = 0; t < limit && clawd.play; t++) clawd.step()
}

test('a tool call locks him in, and the work leans the pick', () => {
  const clawd = new Clawd(seeded(1))
  clawd.resize(100)
  clawd.turnStart()
  clawd.toolStart('code')
  clawd.toolDone('code', false)
  expect(clawd.mood).toBe('lockin')
  const move = nextPlay(clawd)!
  expect([...RIDES, ...WORK_ACTS]).toContain(move)
  expect(clawd.play?.mood).toBe('lockin')

  // edits lean to the laptop and desktop, shell to the skateboard, web to the kite
  const random = seeded(2)
  const share = (names: readonly string[], work: Work, of: string[]) => {
    let n = 0
    for (let i = 0; i < 400; i++) if (of.includes(pick(names, lean(work), random))) n++
    return n / 400
  }
  expect(share(WORK_ACTS, 'code', ['laptop', 'desktop'])).toBeGreaterThan(0.5)
  expect(share(RIDES, 'shell', ['skate'])).toBeGreaterThan(0.4)
  expect(share(RIDES, 'web', ['kite'])).toBeGreaterThan(0.4)
  expect(share(RIDES, 'agent', ['car'])).toBeGreaterThan(0.5)
  expect(share(WORK_ACTS, 'mcp', ['phone'])).toBeGreaterThan(0.3)
  expect(workFor('Edit', 'D:/repo/README.md')).toBe('notes')
  expect(workFor('Write', 'D:/repo/a.ts')).toBe('code')
  expect(workFor('PowerShell')).toBe('shell')
  expect(workFor('mcp__github__get_pr')).toBe('mcp')
})

test('locked in, about every other pick is a ride, and nothing plays twice in a row', () => {
  const clawd = new Clawd(seeded(3))
  clawd.resize(100)
  clawd.turnStart()
  const picks: string[] = []
  let was = clawd.play
  for (let t = 0; t < FPS * 600; t++) {
    if (t % (FPS * 2) === 0) {
      const work = (['code', 'shell', 'web', 'mcp', 'agent', 'other'] as const)[Math.floor(t / (FPS * 30)) % 6]!
      clawd.toolStart(work)
      clawd.toolDone(work, false)
    }
    clawd.step()
    if (clawd.play && clawd.play !== was && clawd.play.mood === 'lockin') picks.push(clawd.play.move)
    was = clawd.play
  }
  expect(picks.length).toBeGreaterThan(40)
  const rides = picks.filter((p) => (RIDES as readonly string[]).includes(p)).length
  expect(rides / picks.length).toBeGreaterThan(0.35)
  expect(rides / picks.length).toBeLessThan(0.65)
  for (let i = 1; i < picks.length; i++) expect(picks[i]).not.toBe(picks[i - 1])
  // never three acts in a row
  for (let i = 2; i < picks.length; i++) {
    const acts = [picks[i], picks[i - 1], picks[i - 2]].filter((p) => !(RIDES as readonly string[]).includes(p!))
    expect(acts.length).toBeLessThan(3)
  }
})

test('a long shell command gets a coffee, held where the site holds it', () => {
  const clawd = new Clawd(seeded(4))
  clawd.resize(100)
  clawd.turnStart()
  clawd.toolStart('shell')
  let move: string | undefined
  for (let i = 0; i < 6 && move !== 'coffee'; i++) {
    move = nextPlay(clawd)
    runOut(clawd)
  }
  expect(move).toBe('coffee')
  // 34 frames, plus 4.5 seconds on the sip
  const coffee = new Clawd(seeded(5))
  coffee.request('coffee')
  coffee.step()
  let ticks = 0
  while (coffee.play && ticks < 1000) {
    coffee.step()
    ticks++
  }
  expect(ticks).toBe(ACTS.coffee!.frames + Math.round(4.5 * FPS))
})

test('quiet turns into chill: a think or a look, then the site picks, then a nap or the pool', () => {
  const clawd = new Clawd(seeded(6))
  clawd.resize(100)
  for (let t = 0; t < FPS * 19; t++) clawd.step()
  expect(clawd.mood).toBe('idle')
  expect(clawd.play).toBeNull()

  const first = nextPlay(clawd)!
  expect(clawd.mood).toBe('chill')
  expect(CHILL_FIRST as readonly string[]).toContain(first)
  expect(clawd.play?.mood).toBe('chill')

  while (clawd.quiet < FPS * 61) clawd.step()
  runOut(clawd)
  const later = nextPlay(clawd)!
  expect([...CHILL, 'walk'] as string[]).toContain(later)

  while (clawd.quiet < FPS * 181) clawd.step()
  runOut(clawd)
  const deep = nextPlay(clawd)!
  expect(CHILL_DEEP as readonly string[]).toContain(deep)
  // he stays there until something happens
  const nap = clawd.play
  for (let t = 0; t < FPS * 120; t++) clawd.step()
  expect(clawd.play).toBe(nap)

  // a tool call ends it, and he locks in
  clawd.turnStart()
  clawd.toolStart('web')
  runOut(clawd)
  expect(clawd.mood).toBe('lockin')
  expect([...RIDES, ...WORK_ACTS] as string[]).toContain(nextPlay(clawd)!)
})

test('a prompt ends a chill act at once so he can hop', () => {
  const clawd = new Clawd(seeded(7))
  clawd.resize(100)
  nextPlay(clawd)
  expect(clawd.play?.mood).toBe('chill')
  clawd.prompt()
  expect(clawd.play).toBeNull()
  expect(clawd.hop.left).toBe(1)
  expect(clawd.bubble?.text).toBe('!')
  clawd.prompt(isThanks('thanks, that works'))
  expect(clawd.hop.left).toBe(2)
  expect(clawd.bubble?.text).toBe('yay')
  expect(isThanks('Thank you!')).toBe(true)
  expect(isThanks('yay')).toBe(true)
  expect(isThanks('thanksgiving plans')).toBe(false)
  expect(isThanks('fix the bug')).toBe(false)
})

test('a long or busy turn ends in one celebration, then "yay"; a short one just hops', () => {
  const clawd = new Clawd(seeded(8))
  clawd.resize(100)
  clawd.turnStart()
  for (let i = 0; i < 6; i++) {
    clawd.toolStart('code')
    clawd.toolDone('code', false)
  }
  runOut(clawd)
  clawd.turnEnd()
  expect(clawd.mood).toBe('celebrate')
  // a ride still out finishes first; then the act
  let move = nextPlay(clawd)!
  while (clawd.play?.mood !== 'celebrate') {
    runOut(clawd)
    move = nextPlay(clawd)!
  }
  expect(CELEBRATE as readonly string[]).toContain(move)
  runOut(clawd, FPS * 30)
  clawd.step()
  expect(clawd.bubble?.text).toBe('yay')
  expect(clawd.mood).toBe('idle')
  // just the one act (a stroll back from the wall aside)
  for (let t = 0; t < FPS * 15; t++) clawd.step()
  expect(clawd.play?.mood).toBeUndefined()

  const quick = new Clawd(seeded(9))
  quick.resize(100)
  quick.turnStart()
  quick.toolStart('other')
  quick.toolDone('other', false)
  runOut(quick)
  quick.turnEnd()
  runOut(quick)
  quick.step()
  expect(quick.bubble?.text).toBe('yay')
  expect(quick.play?.mood).toBeUndefined()
  expect(quick.hop.y).toBeGreaterThan(0)
})

test('a failed tool call still shakes him, "?!"', async ($, on) => {
  on('tool.call', () => ({ ref: 1, result: {}, text: 'no such file', isError: true }))
  await $.tool.call({ tool: 'Bash', command: 'false' })
  const ui = await $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
  const raster = await ui.find({ key: 'clawd' })
  const words = decode(String(raster?.props.cells))
  const text = String.fromCharCode(...words.filter((_, i) => i % 3 === 0))
  expect(text).toContain('?!')

  const clawd = new Clawd(seeded(10))
  clawd.toolStart('shell')
  clawd.toolDone('shell', true)
  expect(clawd.bubble?.text).toBe('?!')
})

// draws every frame of six acts: slow on CI runners, so more than the default 5 s
test('a tall act loses its top rows and never draws outside the band', { timeoutMs: 30_000 }, () => {
  expect(tallest()).toBeGreaterThan(ROWS * 2)
  for (const name of ['heart', 'confetti', 'confettiHappy', 'fishing', 'bubble', 'rainbow']) {
    const clawd = new Clawd(seeded(11))
    clawd.resize(80)
    clawd.center = 40
    clawd.request(name)
    clawd.step()
    expect(clawd.play?.move).toBe(name)
    let ticks = 0
    let isGrounded = false
    while (clawd.play && ticks < 400) {
      const cells = clawd.paint(80, ROWS)
      expect(cells.length).toBe(80 * ROWS * 3)
      const svg = clawd.svg(80, ROWS * 2, 1)
      for (const m of svg.matchAll(/M(-?\d+) (-?\d+)h(\d+)/g)) {
        const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])]
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThan(ROWS * 2)
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x + w).toBeLessThanOrEqual(80)
      }
      isGrounded ||= svg.includes(` ${ROWS * 2 - 1}h`)
      clawd.step()
      ticks++
    }
    expect(clawd.play).toBeNull()
    // feet on the floor: the bottom pixel row is drawn
    expect(isGrounded).toBe(true)
  }
})

test("arcade's 17 colours decode from base 36, every one past the ninth", () => {
  const clawd = new Clawd(seeded(12))
  clawd.resize(80)
  clawd.center = 40
  clawd.request('arcade')
  clawd.step()
  const fills = new Set<string>()
  while (clawd.play) {
    for (const m of clawd.svg(80, ROWS * 2, 1).matchAll(/fill="#([0-9a-f]{6})"/g)) fills.add(m[1]!)
    clawd.step()
  }
  const palette = ACTS.arcade!.palette.map((h) => h.slice(1).toLowerCase())
  expect(palette.length).toBe(17)
  // indices 10 to 16, written a to g; the rest is the palette, nothing else
  for (const hex of palette.slice(10)) expect(fills.has(hex)).toBe(true)
  for (const hex of fills) expect(palette).toContain(hex)
})

test('an act faces the way he does, standing where he is', () => {
  const draw = (facing: 1 | -1) => {
    const clawd = new Clawd(seeded(13))
    clawd.resize(80)
    clawd.center = 40
    clawd.facing = facing
    clawd.request('laptop')
    clawd.step()
    for (let t = 0; t < 10; t++) clawd.step()
    expect(clawd.center).toBe(40)
    return clawd.svg(80, ROWS * 2, 1)
  }
  expect(draw(-1)).not.toBe(draw(1))
})

test('/clawd plays an act by name too', async ($) => {
  const run = (args: string) =>
    $.command.run({
      command: 'clawd',
      args,
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('dancing')).text).toBe('Clawd is off: dancing.')
  expect((await run('berrypicking')).text).toBe('Clawd is off: berryPicking.')
  expect((await run('laptopStation')).text).toBe('Clawd is off: laptop.')
  expect(ACTS.laptopStation).toBeUndefined()
})

test("a mood button plays one of that mood's picks and leaves the session's mood alone", () => {
  const clawd = new Clawd(seeded(14))
  clawd.resize(100)
  clawd.turnStart()
  clawd.toolStart('code')
  clawd.toolDone('code', false)
  runOut(clawd)
  const since = [clawd.idleSince, clawd.lastTool]
  const name = clawd.sample('celebrate')
  expect(CELEBRATE as readonly string[]).toContain(name)
  expect(nextPlay(clawd)).toBe(name)
  expect(clawd.play?.mood).toBeUndefined()
  expect(clawd.cheer).toBeNull()
  expect([clawd.idleSince, clawd.lastTool]).toEqual(since)
  expect(clawd.mood).toBe('lockin')
  // never the same pick twice in a row, and a float ends by itself
  let last = name
  for (let i = 0; i < 20; i++) {
    const next = clawd.sample('chill')
    expect(CHILL as readonly string[]).toContain(next)
    expect(next).not.toBe(last)
    last = next
    runOut(clawd, FPS * 5)
    for (let t = 0; t < FPS * 30 && clawd.play; t++) clawd.step()
    expect(clawd.play?.move).not.toBe(next)
  }
})

test('/multiply opens one by default and never more than three', () => {
  expect(count('')).toEqual({ count: 1, isCapped: false })
  expect(count('2')).toEqual({ count: 2, isCapped: false })
  expect(count('30')).toEqual({ count: 3, isCapped: true })
  expect(count('0')).toBe(null)
  expect(count('lots')).toBe(null)
})

test('each clone opens a PowerShell window in the same folder, its number set for claude', () => {
  expect(windowScript("D:\\Bob's stuff", 2)).toBe(
    "$env:CLAWD_CLONE = '2'; Start-Process powershell -WorkingDirectory 'D:\\Bob''s stuff' " +
      "-ArgumentList '-NoExit', '-Command', 'claude'",
  )
  // remote control only when the option is on
  expect(windowScript('C:\\work', 1, true)).toContain("'-Command', 'claude --remote-control'")
  // PowerShell ends a single-quoted string at a curly quote too: each is doubled
  expect(windowScript('D:\\x\u2019; calc; \u2018y', 1)).toContain(
    "-WorkingDirectory 'D:\\x\u2019\u2019; calc; \u2018\u2018y' ",
  )
  // base64 of the UTF-16LE text, as -EncodedCommand reads it
  expect(encode('hi')).toBe('aABpAA==')
  expect(encode('a·')).toBe('YQC3AA==')
  expect(windowArgv('C:\\work', 1).slice(0, 4)).toEqual([
    'powershell',
    '-NoProfile',
    '-NonInteractive',
    '-EncodedCommand',
  ])
  expect(cloneNumber('2')).toBe(2)
  expect(cloneNumber(undefined)).toBe(null)
  expect(cloneNumber('7')).toBe(null)
})

test('/multiply opens nothing off Windows, and says why', async ($, on) => {
  const ran: string[][] = []
  on('env.get', () => ({ value: undefined }))
  on('process.run', ($, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  const said = await $.command.run({
    command: 'multiply',
    args: '2',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(said.text).toContain('only works on Windows')
  expect(ran.filter((argv) => argv[0] === 'powershell')).toEqual([])
})

test('/multiply on Windows opens a window per clone, plain claude unless the option is on', async ($, on) => {
  const ran: string[][] = []
  on('env.get', ($, e) => ({ value: e.name === 'OS' ? 'Windows_NT' : undefined }))
  on('session.cwd', () => ({ value: 'C:\\work' }))
  on('process.run', ($, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  const said = await $.command.run({
    command: 'multiply',
    args: '2',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(said.text).toBe('Opened 2 clones.')
  const windows = ran.filter((argv) => argv[0] === 'powershell')
  expect(windows.length).toBe(2)
  // the option is off by default: no --remote-control
  expect(windows[0]).toEqual(windowArgv('C:\\work', 1, false))
  expect(windows[1]).toEqual(windowArgv('C:\\work', 2, false))
})

test('the clone bit splits copies out of him, holds them, then pops them off', () => {
  const clawd = new Clawd(() => 0.5)
  clawd.resize(120)
  clawd.center = 60
  const before = clawd.paint(120, ROWS)
  const drawn = (cells: Uint32Array) => {
    let n = 0
    for (let i = 0; i < cells.length; i += 3) if (cells[i] !== 32) n++
    return n
  }
  clawd.clone(3)
  for (let t = 0; t < 12; t++) clawd.step()
  // the bubble adds a few cells; three more of him add far more
  expect(drawn(clawd.paint(120, ROWS))).toBeGreaterThan(drawn(before) * 3)
  for (let t = 12; t < CLONE_TICKS; t++) clawd.step()
  expect(clawd.cloneOffsets(20)).toEqual([])
})

test('/clawd context: the directory after the model, the start only when it differs', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const parts = { weather: new Weather(), lens: new Lens(), cache: new Cache(), compactor: new Compactor(), now }
  const home = '/home/ada'

  const same = report({ ...parts, dirs: { cwd: '/home/ada/dev/app', started: '/home/ada/dev/app', home } })
  expect(same.split('\n')[0]).toBe('Dir      ~/dev/app')
  expect(same).not.toContain('Started')

  const moved = report({ ...parts, dirs: { cwd: '/tmp/wt/feat', started: '/home/ada/dev/app', home } })
  expect(moved.split('\n').slice(0, 3)).toEqual([
    'Dir      /tmp/wt/feat',
    'Started  ~/dev/app',
    'Context  no reading yet; the first reply brings one',
  ])

  // without a known start, the current directory alone; without dirs, no line
  expect(report({ ...parts, dirs: { cwd: '/srv/x', started: '', home } }).split('\n')[1]).toMatch(/^Context/)
  expect(report(parts)).not.toContain('Dir ')
})

test('the home directory reads as ~, and only on a whole path segment', () => {
  expect(tilde('/home/ada', '/home/ada')).toBe('~')
  expect(tilde('/home/ada/dev', '/home/ada/')).toBe('~/dev')
  expect(tilde('/home/adaline/dev', '/home/ada')).toBe('/home/adaline/dev')
  expect(tilde('C:\\Users\\ada\\dev', 'C:\\Users\\ada')).toBe('~\\dev')
  expect(tilde('/srv/app', undefined)).toBe('/srv/app')
})

test('each session keeps its own Started across a reload, and old ones are pruned', async () => {
  const kept = new Map<string, unknown>([
    ['started', { session: 'old', dir: '/legacy' }],
    ['started:stale', { dir: '/gone', at: 0 }],
  ])
  const store = {
    get: async (k: string) => kept.get(k),
    set: async (k: string, v: unknown) => void kept.set(k, JSON.parse(JSON.stringify(v))),
    delete: async (k: string) => void kept.delete(k),
    keys: async () => [...kept.keys()],
  }
  const t = KEEP_MS + 1000
  expect(await keepStarted(store, 'a', '/home/ada/dev/app', t)).toBe('/home/ada/dev/app')
  // a second session (as after /multiply) starts elsewhere
  expect(await keepStarted(store, 'b', '/tmp/other', t + 1)).toBe('/tmp/other')
  // session a reloads after moving to a worktree: it keeps its own start
  expect(await keepStarted(store, 'a', '/tmp/wt/feat', t + 2)).toBe('/home/ada/dev/app')
  expect(await keepStarted(store, 'b', '/tmp/wt/b', t + 3)).toBe('/tmp/other')
  expect([...kept.keys()].sort()).toEqual(['started:a', 'started:b'])
})

test('model ids read as the status line names them; unknown ones as they came', () => {
  expect(displayName('claude-opus-5-6')).toBe('Opus 5.6')
  expect(displayName('claude-opus-5-5')).toBe('Opus 5.5')
  expect(displayName('claude-fable-5-2')).toBe('Fable 5.2')
  expect(displayName('claude-sonnet-5-6[1m]')).toBe('Sonnet 5.6')
  expect(displayName('claude-haiku-5-5-20261001')).toBe('Haiku 5.5')
  expect(displayName('claude-sonnet-4-20250514')).toBe('Sonnet 4')
  expect(displayName('claude-3-5-sonnet-20241022')).toBe('Sonnet 3.5')
  expect(displayName('us.anthropic.claude-opus-5-6-v1:0')).toBe('Opus 5.6')
  expect(displayName('opus[1m]')).toBe('Opus')
  expect(displayName('gpt-oss-120b')).toBe('gpt-oss-120b')
})

test('the seat takes each request, and a switch drops the effort until the next one', () => {
  const seat = new Seat()
  expect(seat.forms()).toEqual([])
  seat.request('claude-opus-5-6', 'medium')
  expect(seat.text).toBe('Opus 5.6 · medium')
  expect(seat.forms().map(text)).toEqual(['Opus 5.6 · medium', 'Opus 5.6'])
  seat.switched('claude-opus-5-6')
  expect(seat.text).toBe('Opus 5.6 · medium')
  seat.switched('claude-haiku-5-5')
  expect(seat.text).toBe('Haiku 5.5')
  expect(seat.forms().map(text)).toEqual(['Haiku 5.5'])
  seat.request('claude-haiku-5-5', undefined)
  expect(seat.text).toBe('Haiku 5.5')
  seat.request('claude-sonnet-5-6', 'xhigh')
  expect(seat.text).toBe('Sonnet 5.6 · xhigh')
})

test('the model and effort open the line and give way last: the effort, then the model', () => {
  const weather = new Weather()
  const now = Date.parse('2026-10-04T12:00:00Z')
  weather.record({ tokens: 20_000, window: 200_000 }, [])
  weather.record({ tokens: 36_000, window: 200_000, percent: 18 }, [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-04T14:10:00Z' },
    { kind: 'seven_day', percentUsed: 23.5, resetsAt: '2026-10-07T16:00:00Z' },
  ])
  const seat = new Seat()
  seat.request('claude-opus-5-6', 'medium')
  const steps = [180, 127, 67, 60, 51, 40, 30].map((columns) => {
    const { left, right } = weather.line(columns, now, [], seat.forms())
    return `${text(left)} | ${text(right)}`
  })
  expect(steps).toEqual([
    'Opus 5.6 · medium   ☀  Clear  18% of ctx (36k/200k)  ▄█  ▲ +16k | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    'Opus 5.6 · medium   ☀  Clear  18% of ctx (36k/200k) | 5h ━━━━━━━━ 93% left ↻ 2h 10m   week ━━━━━━━━ 77% left ↻ 3d 4h',
    'Opus 5.6 · medium   ☀  Clear  18% ctx | 5h 93% left   week 77% left',
    'Opus 5.6 · medium   ☀  18% ctx | 5h 93% left   week 77% left',
    'Opus 5.6   ☀  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
    '☀  18% ctx | 5h 93% left   week 77% left',
  ])
  // before any figures the head stands alone
  expect(text(new Weather().line(80, now, [], seat.forms()).left)).toBe('Opus 5.6 · medium')
})

test("the main loop's requests set the model and effort; a subagent's do not", async ($, on) => {
  mock.clock(on)
  // the bottom of the chain: an empty answer, no request
  // eslint-disable-next-line require-yield
  on('turn.step', async function* ($, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' as const, usage: null }
  })
  const step = async (model: string, effort: 'low' | 'medium' | undefined, agentId?: string) => {
    const stream = $.turn.step({ turnId: 't1', index: 0, model, effort, messageCount: 1, agentId })
    for await (const _ of stream) {
      // drained
    }
  }
  const clawdContext = async () =>
    (
      await $.command.run({
        command: 'clawd',
        args: 'context',
        origin: { kind: 'composer' },
        presentation: { isFullscreen: false, columns: 80 },
      })
    ).text ?? ''
  await step('claude-opus-5-6', 'medium')
  await step('claude-haiku-5-5', 'low', 'agent-1')
  const out = await clawdContext()
  expect(out.split('\n')[0]).toBe('Model    Opus 5.6 · medium')
  const band = JSON.stringify(
    await (
      await $.ui.mount({ plugin: 'clawd-buddy', surface: 'terminal', component: 'AbovePrompt', props: PROPS })
    ).drawn(),
  )
  expect(band).toContain('Opus 5.6')
  expect(band).toContain(' · medium')
  const pane = JSON.stringify(
    await (
      await $.ui.mount({
        plugin: 'clawd-buddy',
        surface: 'terminal',
        component: 'Pane',
        requestId: 'clawd-buddy',
        props: {
          title: 'clawd-buddy',
          isFocused: false,
          bodyColumns: 50,
          placement: 'dock',
          scroll: { offset: 0, bodyRows: 30 },
          view: {},
        },
      })
    ).drawn(),
  )
  expect(pane).toContain('Opus 5.6')
  expect(pane).toContain(' · medium')
  // /effort or /model shows on the next request
  await step('claude-fable-5-2', 'low')
  expect((await clawdContext()).split('\n')[0]).toBe('Model    Fable 5.2 · low')
})

test(
  'with Show Clawd off the band draws the lines and buttons alone, on both surfaces',
  { options: { showClawd: false } },
  async ($) => {
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ plugin: 'clawd-buddy', surface, component: 'AbovePrompt', props: PROPS })
      expect(await ui.find({ type: 'Raster' })).toBeUndefined()
      expect(await ui.find({ type: 'Svg' })).toBeUndefined()
      expect(await ui.find({ key: 'clawd-toggle' })).toBeUndefined()
      expect(await ui.find({ key: 'do-jump' })).toBeUndefined()
      expect(await ui.find({ key: 'compact' })).toBeDefined()
    }
    const said = await $.command.run({
      command: 'clawd',
      args: 'skate',
      origin: { kind: 'composer' },
      presentation: { isFullscreen: false, columns: 80 },
    })
    expect(said.text).toContain('/clawd context')
    expect(said.text).toContain('Show Clawd')
  },
)

test('a context with no fill yet drops the readings of the conversation before it', () => {
  const weather = new Weather()
  weather.record({ tokens: 177_295, window: 1_000_000, percent: 18 }, [{ kind: 'five_hour', percentUsed: 7 }])
  // limits alone say nothing about the context
  weather.record(undefined, [{ kind: 'five_hour', percentUsed: 8 }])
  expect(weather.current()?.reading.percent).toBe(18)
  weather.record({ window: 1_000_000 }, [])
  expect(weather.current()).toBeNull()
  expect(weather.windowsLeft()[0]).toMatchObject({ label: '5h', left: 92 })
})

test('/clear takes the old context off the band at once', async ($, on) => {
  mock.clock(on)
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('session.end', ($, e) => ({ sessionId: e.sessionId }))
  await $.session.measure({
    context: { tokens: 177_295, window: 1_000_000, percent: 18 },
    rateLimits: [],
    changed: ['context'],
  })
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { ...PROPS, bodyColumns: 120 },
  })
  expect(JSON.stringify(await ui.drawn())).toContain('18%')
  await $.session.end({ reason: 'clear', sessionId: 'before' } as Parameters<typeof $.session.end>[0])
  expect(JSON.stringify(await ui.drawn())).not.toContain('18%')
})

test('the fill is measured against the auto-compact window, with the whole window beside it', () => {
  const now = Date.parse('2026-10-04T12:00:00Z')
  const weather = new Weather()
  const lens = new Lens()
  const compactor = new Compactor()
  weather.compactWindow = () => compactor.window(lens.breakdown?.rawMaxTokens ?? 0)
  weather.record({ tokens: 110_000, window: 1_000_000, percent: 11 }, [])
  const line = () => text(weather.line(160, now).left)
  // no auto-compact window known: the model's own
  expect(line()).toBe('☀  Clear  11% of ctx (110k/1M)')
  // Claude Code compacts within 400k
  lens.set({ ...BREAKDOWN, totalTokens: 110_000, rawMaxTokens: 400_000, percentage: 28 }, false)
  expect(line()).toBe('☁  Cloudy  28% of ctx (110k/400k)')
  expect(weather.fill(110_000)).toEqual({ percent: 28, window: 400_000, full: { percent: 11, window: 1_000_000 } })
  const said = () => report({ weather, lens, cache: new Cache(), compactor, now })
  expect(said()).toContain('28% of the 400k auto-compact window, 11% of 1M (110k used)')
  expect(lens.summary(weather.compactWindow())).toBe(' 28% · 110k / 400k')
  // the slider wins only when it comes sooner
  compactor.restore({ on: true, at: 500_000 })
  expect(weather.compactWindow()).toBe(400_000)
  compactor.set(300_000)
  expect(line()).toBe('☁  Cloudy  37% of ctx (110k/300k)')
  expect(lens.summary(weather.compactWindow())).toBe(' 37% · 110k / 300k')
})

test('the sidebar shows both shares', async ($, on) => {
  on('session.measure', ($, e) => ({ changed: e.changed }))
  const context = { tokens: 110_000, window: 1_000_000, percent: 11 }
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      rateLimits: [],
      context: { ...context, breakdown: { ...BREAKDOWN, totalTokens: 110_000, rawMaxTokens: 400_000, percentage: 28 } },
    } as never,
  }))
  await $.session.measure({ context, rateLimits: [], changed: ['context'] })
  const ui = await $.ui.mount({
    plugin: 'clawd-buddy',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'clawd-buddy',
    props: {
      title: 'clawd-buddy',
      isFocused: false,
      bodyColumns: 50,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  })
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain(' 28% ')
  expect(drawn).toContain(' of auto-compact')
  expect(drawn).toContain('110k of 400k')
  expect(drawn).toContain('11% of the full 1M window')
})

// One session on a fake clock. `usage` answers `delay` ms late with the figures of the
// conversation it was asked in, as a slow host does; `compacted` names the conversation
// each compaction landed on.
async function twoConversations(
  $: Parameters<Parameters<typeof test>[1]>[0],
  on: Parameters<Parameters<typeof test>[1]>[1],
) {
  const time = mock.clock(on, { now: 1_800_000_000_000 })
  mock.store(on)
  const host = {
    tokens: 180_000,
    delay: 0,
    endDelay: 0,
    compactDelay: 0,
    asked: 0,
    compacted: [] as number[],
    id: 'after',
  }
  const context = () => ({ tokens: host.tokens, window: 1_000_000, percent: host.tokens / 10_000 })
  on('session.measure', ($, e) => ({ changed: e.changed }))
  on('session.usage', async () => {
    host.asked++
    const { tokens } = host
    const breakdown = { ...BREAKDOWN, totalTokens: tokens, percentage: tokens / 10_000 }
    const value = { startedAt: 0, rateLimits: [], context: { ...context(), breakdown } }
    if (host.delay > 0) await time.sleep(host.delay)
    return { value } as never
  })
  on('session.id', () => ({ value: host.id }) as never)
  on('session.compact', async () => {
    host.compacted.push(host.tokens)
    if (host.compactDelay > 0) await time.sleep(host.compactDelay)
    return { skip: 'stand-in' }
  })
  on('session.end', async ($, e) => {
    if (host.endDelay > 0) await time.sleep(host.endDelay)
    return { sessionId: e.sessionId }
  })
  const at = { plugin: 'clawd-buddy', surface: 'terminal' } as const
  const band = () => $.ui.mount({ ...at, component: 'AbovePrompt', props: { ...PROPS, bodyColumns: 120 } })
  const pane = () =>
    $.ui.mount({
      ...at,
      component: 'Pane',
      requestId: 'clawd-buddy',
      props: {
        title: 'clawd-buddy',
        isFocused: false,
        bodyColumns: 50,
        placement: 'dock',
        scroll: { offset: 0, bodyRows: 60 },
        view: {},
      },
    })
  return {
    time,
    host,
    band,
    pane,
    drawn: async () => JSON.stringify(await (await band()).drawn()),
    compactLabel: async () => (await (await band()).find({ key: 'compact' }))?.props.label,
    measure: () => $.session.measure({ context: context(), rateLimits: [], changed: ['context'] }),
    // the session keeps its id until session.end is over, as in the host
    swap: async (reason: 'clear' | 'resume', bound = 'after') => {
      host.id = 'before'
      await $.session.end({ reason, sessionId: 'before' } as Parameters<typeof $.session.end>[0])
      host.id = bound
    },
    clawd: (args: string) =>
      $.command.run({
        command: 'clawd',
        args,
        origin: { kind: 'composer' },
        presentation: { isFullscreen: false, columns: 80 },
      }),
  }
}

for (const reason of ['clear', 'resume'] as const) {
  test(`/${reason}: a read still under way does not bring the old figures back`, async ($, on) => {
    const s = await twoConversations($, on)
    s.host.delay = 500
    const read = s.clawd('context')
    await s.time.settle()
    expect(s.host.asked).toBe(1)
    await s.swap(reason)
    s.host.tokens = 20_000
    await s.time.advance(600)
    await read
    expect(await s.drawn()).not.toContain('18%')
    // the new conversation's own read, a second after the swap, still lands
    await s.time.advance(1000)
    expect(await s.drawn()).toContain('2% · 20k / 1M')
    expect(await s.drawn()).not.toContain('18%')
  })

  test(`/${reason}: a measure's late categories do not land on the new conversation`, async ($, on) => {
    const s = await twoConversations($, on)
    s.host.delay = 500
    await s.measure()
    await s.time.settle()
    expect(s.host.asked).toBe(1)
    await s.swap(reason)
    await s.time.advance(600)
    expect(await (await s.band()).find({ key: 'lens' })).toBeUndefined()
    // a measure of the new conversation, with a reading of its own
    s.host.tokens = 20_000
    s.host.delay = 0
    await s.measure()
    await s.time.settle()
    expect(await s.drawn()).toContain('2% · 20k / 1M')
  })

  test(`/${reason}: an auto-compact about to run does not compact the new conversation`, async ($, on) => {
    const s = await twoConversations($, on)
    await (await s.pane()).press({ key: 'auto-toggle' })
    s.host.tokens = 600_000
    await s.measure()
    await s.time.advance(500)
    expect(await s.compactLabel()).toBe('compacting…')
    await s.swap(reason)
    expect(await s.compactLabel()).toBe('compact')
    s.host.tokens = 700_000
    await s.time.advance(400)
    // the new one is past the threshold too: its own auto-compact runs, once, on its own time
    await s.measure()
    await s.time.advance(900)
    expect(s.host.compacted).toEqual([])
    await s.time.advance(200)
    expect(s.host.compacted).toEqual([700_000])
  })
}

test('/clear: an auto-compact that comes due while the old conversation is ending does not run', async ($, on) => {
  const s = await twoConversations($, on)
  await (await s.pane()).press({ key: 'auto-toggle' })
  s.host.tokens = 600_000
  await s.measure()
  await s.time.advance(900)
  s.host.endDelay = 300
  const swap = s.swap('clear')
  await s.time.advance(300)
  await swap
  await s.time.advance(2000)
  expect(s.host.compacted).toEqual([])
})

test('/clear: an exact count under way is dropped, and does not end the count that follows', async ($, on) => {
  const s = await twoConversations($, on)
  await s.measure()
  await s.time.settle()
  await (await s.band()).press({ key: 'lens-toggle' })
  s.host.delay = 5000
  const first = (await s.band()).press({ key: 'lens-count' })
  await s.time.settle()
  expect(await s.drawn()).toContain('counting…')

  await s.swap('clear')
  s.host.tokens = 20_000
  s.host.delay = 0
  await s.time.advance(1000)
  expect(await s.drawn()).toContain('2% · 20k / 1M')
  // the button is back: the old count is not waited for
  s.host.delay = 6000
  const second = (await s.band()).press({ key: 'lens-count' })
  await s.time.settle()
  await s.time.advance(4500)
  await first
  // the first count has answered; the second has not
  expect(await s.drawn()).not.toContain('18%')
  expect(await s.drawn()).toContain('counting…')
  await s.time.advance(2000)
  await second
  expect(await s.drawn()).toContain('exactly, with the token-count API')
  expect(await s.drawn()).toContain('2% · 20k / 1M')
})

test('/clear twice: only the last one reads the figures again', async ($, on) => {
  const s = await twoConversations($, on)
  await s.swap('clear')
  await s.time.advance(900)
  await s.swap('clear')
  // the first swap's second is up, the last one's is not
  await s.time.advance(200)
  expect(s.host.asked).toBe(0)
  await s.time.advance(900)
  expect(s.host.asked).toBe(1)
})

test('/clear: a compaction of the old conversation does not end the wait of a new one', async ($, on) => {
  const s = await twoConversations($, on)
  const compact = async () => {
    await (await s.band()).press({ key: 'compact' })
    return (await s.band()).press({ key: 'compact' })
  }
  s.host.compactDelay = 500
  const first = compact()
  await s.time.settle()
  expect(await s.compactLabel()).toBe('compacting…')
  await s.swap('clear')
  expect(await s.compactLabel()).toBe('compact')
  s.host.compactDelay = 2000
  const second = compact()
  await s.time.settle()
  expect(await s.compactLabel()).toBe('compacting…')
  await s.time.advance(600)
  await first
  expect(await s.compactLabel()).toBe('compacting…')
  await s.time.advance(2000)
  await second
  expect(await s.compactLabel()).toBe('compact')
})

test('/clear: a new conversation bound late is read once it is there, never the old one', async ($, on) => {
  const s = await twoConversations($, on)
  await s.measure()
  await s.time.settle()
  // another mod keeps the old session bound after this one is done with session.end
  await s.swap('clear', 'before')
  await s.time.advance(1100)
  expect(await s.drawn()).not.toContain('18%')
  s.host.id = 'after'
  s.host.tokens = 20_000
  await s.time.advance(1000)
  expect(await s.drawn()).toContain('2% · 20k / 1M')
})

test('/resume of the same session, whose id stays, is still read', async ($, on) => {
  const s = await twoConversations($, on)
  s.host.tokens = 20_000
  await s.swap('resume', 'before')
  await s.time.advance(4900)
  expect(s.host.asked).toBe(0)
  await s.time.advance(200)
  expect(s.host.asked).toBe(1)
  expect(await s.drawn()).toContain('2% · 20k / 1M')
})

test('/clear: the old figures go even while another mod holds session.end up', async ($, on) => {
  const s = await twoConversations($, on)
  await s.measure()
  await s.time.settle()
  s.host.endDelay = 60_000
  const swap = s.swap('clear')
  await s.time.settle()
  expect(await s.drawn()).not.toContain('18%')
  // the host stops waiting for it and binds the new conversation
  s.host.id = 'after'
  s.host.tokens = 20_000
  await s.time.advance(1100)
  expect(await s.drawn()).toContain('2% · 20k / 1M')
  // the other mod letting go at last takes nothing from the new conversation
  // (looked at before a second read could put it back)
  await s.time.advance(58_950)
  await swap
  expect(await s.drawn()).toContain('2% · 20k / 1M')
})

test('/clear: a button waiting for its second press starts over, on its own time', async ($, on) => {
  const s = await twoConversations($, on)
  const label = async (key: string) => (await (await s.band()).find({ key }))?.props.label
  for (const key of ['compact', 'clear']) {
    await (await s.band()).press({ key })
    expect(await label(key)).toBe(`press again to ${key}`)
    await s.time.advance(1000)
    await s.swap('clear')
    expect(await label(key)).toBe(key)
    await s.time.advance(2000)
    await (await s.band()).press({ key })
    // the first press's four seconds are up; the second's are not
    await s.time.advance(1500)
    expect(await label(key)).toBe(`press again to ${key}`)
    await s.time.advance(3000)
    expect(await label(key)).toBe(key)
  }
})

test('/clear: an auto-compact set off while the old conversation is ending does not run', async ($, on) => {
  const s = await twoConversations($, on)
  await (await s.pane()).press({ key: 'auto-toggle' })
  s.host.tokens = 600_000
  s.host.endDelay = 300
  const swap = s.swap('clear')
  await s.time.advance(100)
  await s.measure()
  await s.time.advance(200)
  await swap
  await s.time.advance(1500)
  expect(s.host.compacted).toEqual([])
})

// Another mod can hold session.end up before it gets here, until the host stops waiting and
// binds the new conversation: the event then comes late, for a session already gone.
test('/clear told late keeps what the new conversation has', async ($, on) => {
  const s = await twoConversations($, on)
  await (await s.pane()).press({ key: 'auto-toggle' })
  s.host.tokens = 700_000
  await s.measure()
  await s.time.settle()
  const end = { reason: 'clear', sessionId: 'before' } as Parameters<typeof $.session.end>[0]
  await $.session.end(end)
  expect(await s.drawn()).toContain('700k')
  expect(s.host.compacted).toEqual([])
  await s.time.advance(1100)
  expect(s.host.compacted).toEqual([700_000])
})

test('/clear told late reads the new conversation in place of the old figures', async ($, on) => {
  const s = await twoConversations($, on)
  await s.measure()
  await s.time.settle()
  expect(await s.drawn()).toContain('18%')
  s.host.tokens = 20_000
  const end = { reason: 'clear', sessionId: 'before' } as Parameters<typeof $.session.end>[0]
  await $.session.end(end)
  await s.time.settle()
  expect(await s.drawn()).toContain('2% · 20k / 1M')
  expect(await s.drawn()).not.toContain('18%')
})

test('an auto-compact does not run once the session has changed, told of it or not', async ($, on) => {
  const s = await twoConversations($, on)
  await (await s.pane()).press({ key: 'auto-toggle' })
  s.host.id = 'before'
  s.host.tokens = 600_000
  await s.measure()
  await s.time.advance(500)
  s.host.id = 'after'
  s.host.tokens = 20_000
  await s.time.advance(1000)
  expect(s.host.compacted).toEqual([])
  expect(await s.compactLabel()).toBe('compact')
})
