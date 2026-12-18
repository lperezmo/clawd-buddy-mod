// What it needs of `$.store`: the plain reads and writes, so a test can stand in for it.
type Store = {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<unknown>
  delete(key: string): Promise<unknown>
  keys(): Promise<string[]>
}

const PREFIX = 'started:'
// another session's start is dropped once it is this old
export const KEEP_MS = 7 * 24 * 60 * 60 * 1000

// The session's starting directory, kept per session so sessions side by side
// (after /multiply) don't overwrite one another; a reload finds its own.
// Other sessions' entries older than a week are dropped.
export async function keepStarted(store: Store, session: string, cwd: string, now: number): Promise<string> {
  const key = PREFIX + session
  const was = (await store.get(key)) as { dir?: unknown } | undefined
  const dir = typeof was?.dir === 'string' ? was.dir : cwd
  await store.set(key, { dir, at: now })
  for (const k of await store.keys()) {
    if (k === 'started') {
      // the one entry all sessions shared before 2.1.1
      await store.delete(k)
    } else if (k.startsWith(PREFIX) && k !== key) {
      const at = ((await store.get(k)) as { at?: unknown } | undefined)?.at
      if (typeof at !== 'number' || now - at > KEEP_MS) {
        await store.delete(k)
      }
    }
  }
  return dir
}
