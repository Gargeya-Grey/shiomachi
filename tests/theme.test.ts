import type { ThemeSetArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { moonAt, seasonAt } from '../hooks/almanac'
import { sceneFor } from '../hooks/scene'

// WCAG relative luminance and contrast ratio of two six-digit hex colors.
const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(c => {
    const s = c / 255

    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)

  return (hi! + 0.05) / (lo! + 0.05)
}

// A winter day, two days before the full moon of 24 December 2026.
const WINTER_NOON = Date.UTC(2026, 11, 22, 6, 30)

const start = async ($: any, on: any, now = WINTER_NOON) => {
  const seen: { looks: ThemeSetArgs[]; toasts: unknown[] } = { looks: [], toasts: [] }
  mock.clock(on, { now })
  on('theme.set', (_: unknown, e: ThemeSetArgs) => {
    seen.looks.push(e)

    return { value: { isDrawn: true } }
  })
  on('ui.toast', (_: unknown, e: unknown) => {
    seen.toasts.push(e)

    return { value: undefined }
  })
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', (_: unknown, e: { answer: string }) => ({ text: e.answer }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  return seen
}

const BACKDROP = { plugin: 'shiomachi', component: 'Backdrop', props: { scene: 'shiomachi', plugin: 'shiomachi', glass: false } }
const picturesOn = async ($: any, surface: 'desktop' | 'mobile') => {
  const ui = await $.ui.mount({ ...BACKDROP, surface })
  const pictures = (await ui.findAll({ type: 'Svg' })).map((found: any) => String(found.props.source))
  const shaders = (await ui.findAll({ type: 'Shader' })).length
  await ui.unmount()

  return { pictures: pictures as string[], shaders: shaders as number }
}

// The app leaves a picture blank past this many characters, counted after it has written the markup out again.
const LIMIT = 131_072
// How long that gets: a tag that closes itself is spelled out, `#fff` in a style sheet turns into `rgb(255, 255, 255)`,
// and a space goes in around its marks.
const writtenOut = (picture: string) => {
  const closed = [...picture.matchAll(/<(\w+)[^>]*\/>/g)].reduce((sum, [, tag]) => sum + tag!.length + 2, 0)
  const sheet = [...picture.matchAll(/<style>(.*?)<\/style>/gs)].map(([, css]) => css!).join('')
  const colors = (sheet.match(/#[0-9a-f]{3,6}\b/gi) ?? []).reduce((sum, hex) => sum + 'rgb(255, 255, 255)'.length - hex.length, 0)

  return picture.length + closed + colors + (sheet.match(/[{}:;,]/g) ?? []).length
}

const inputs = (look: ThemeSetArgs, mode: 'light' | 'dark') => (look.colors as any).inputs[mode] as Record<string, string>
const SURFACES = { light: ['gray-0', 'gray-10', 'gray-20'], dark: ['gray-900', 'gray-850', 'gray-830'] }

test('the app takes the whole theme at the first try, sound and message style included', async ($, on) => {
  const { looks, toasts } = await start($, on)

  expect(looks.length).toBe(1)
  expect(looks[0]!.backdrop).toEqual({ scene: 'shiomachi', glass: { blur: 14, opacity: 0.45 } })
  expect([looks[0]!.sound !== undefined, looks[0]!.style !== undefined]).toEqual([true, true])
  expect(toasts).toEqual([])
})

test('a session that draws no theme gets no status note', async ($, on) => {
  const notes: unknown[] = []
  mock.clock(on, { now: WINTER_NOON })
  on('theme.set', () => ({ value: { isDrawn: false, reason: 'the terminal draws no theme' } }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.status', (_: unknown, e: unknown) => {
    notes.push(e)

    return { value: undefined }
  })
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(notes).toEqual([])
})

test('no light surface is near white', async ($, on) => {
  const light = inputs((await start($, on)).looks[0]!, 'light')

  for (const name of SURFACES.light) {
    expect({ name, soft: luminance(light[name]!) < 0.93 }).toEqual({ name, soft: true })
  }
})

test('no surface, text or accent is green', async ($, on) => {
  const look = (await start($, on)).looks[0]!

  for (const mode of ['light', 'dark'] as const) {
    for (const [name, value] of Object.entries(inputs(look, mode))) {
      if (/^(gray|role-accent)-/.test(name) && /^#[0-9a-f]{6}$/i.test(value)) {
        const [r, g, b] = channels(value)
        expect({ mode, name, green: g! > r! && g! > b! }).toEqual({ mode, name, green: false })
      }
    }
  }
})

test('text and accent stand out from every surface, in both modes', async ($, on) => {
  const look = (await start($, on)).looks[0]!
  // [ink, lowest ratio against any surface]
  const floors: Record<'light' | 'dark', [string, number][]> = {
    light: [['gray-900', 7], ['gray-400', 4.5], ['role-accent-600', 4.5]],
    dark: [['gray-50', 7], ['gray-400', 4.5], ['role-accent-250', 4.5]],
  }

  for (const mode of ['light', 'dark'] as const) {
    const colors = inputs(look, mode)
    for (const [ink, floor] of floors[mode]) {
      for (const name of SURFACES[mode]) {
        expect({ mode, ink, name, enough: ratio(colors[ink]!, colors[name]!) >= floor }).toEqual({ mode, ink, name, enough: true })
      }
    }
    expect({ mode, enough: ratio(colors['role-accent-on']!, colors['role-accent-fill']!) >= 4.5 }).toEqual({ mode, enough: true })
  }
})

test("a message's words clear 3:1 on every color of its gate", async ($, on) => {
  const look = (await start($, on)).looks[0]!
  const paths = (look.style as any).UserMessage.fill.vector.paths as { color: string }[]

  for (const [mode, words, card] of [['light', 'gray-900', 'gray-0'], ['dark', 'gray-50', 'gray-830']] as const) {
    const colors = inputs(look, mode)
    for (const { color } of paths) {
      const behind = color.startsWith('#') ? color : colors[card]!
      expect({ mode, color, enough: ratio(colors[words]!, behind) >= 3 }).toEqual({ mode, color, enough: true })
    }
  }
})

test('the backdrop is still pictures: three in a window, one on a phone', async ($, on) => {
  await start($, on)
  const [desktop, mobile] = [await picturesOn($, 'desktop'), await picturesOn($, 'mobile')]

  expect([desktop.pictures.length, desktop.shaders, mobile.pictures.length, mobile.shaders]).toEqual([3, 0, 1, 0])
})

test('nothing in the scene moves or answers the pointer', () => {
  for (const season of [0, 1, 2, 3]) {
    const scene = sceneFor(season, 0.45)
    for (const picture of [...scene.window, scene.phone]) {
      expect(picture.match(/<(animate|set)|@keyframes|animation|transition|:hover/g)).toBe(null)
    }
  }
})

test('the app draws every picture, in each season and under each moon', () => {
  for (const season of [0, 1, 2, 3]) {
    for (let moon = 0; moon < 1; moon += 0.05) {
      const scene = sceneFor(season, moon)
      for (const [name, picture] of Object.entries({ land: scene.window[0], water: scene.window[1], front: scene.window[2], phone: scene.phone })) {
        const ids = new Set([...picture.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id))
        const lost = [...picture.matchAll(/(?:url\(#|href="#)([^)"]+)/g)].map(([, id]) => id).filter(id => !ids.has(id))
        expect({ name, season, fits: writtenOut(picture) < LIMIT, marks: /@\w+@/.test(picture), lost }).toEqual({ name, season, fits: true, marks: false, lost: [] })
      }
    }
  }
})

test("a window's pictures follow it when it is resized", () => {
  // Chrome reads the size of a nested picture once, so a part is placed by a CSS transform alone.
  for (const picture of sceneFor(0, 0.45).window) {
    expect({ nested: picture.split('<svg').length - 2, fixed: / viewBox=/.test(picture) }).toEqual({ nested: 0, fixed: false })
  }
})

test('the scene opens in the real season, under the real moon', async ($, on) => {
  await start($, on)

  expect((await picturesOn($, 'desktop')).pictures).toEqual([...sceneFor(0, moonAt(WINTER_NOON)).window])
  const [winter, summer, dark, full] = [sceneFor(0, 0.5), sceneFor(2, 0.5), sceneFor(0, 0), sceneFor(0, 0.5)]
  expect([winter.window[2] === summer.window[2], dark.window[0] === full.window[0]]).toEqual([false, false])
})

test('a turn leaves the scene as it was, and a later night brings its own moon', async ($, on) => {
  let now = WINTER_NOON
  const seen = await start($, on)
  const before = (await picturesOn($, 'desktop')).pictures
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.turn.complete({ answer: 'done', durationMs: 1000, isAborted: false, reason: 'answer', turnId: 't1' })

  expect([(await picturesOn($, 'desktop')).pictures, seen.looks.length]).toEqual([before, 1])
  now += 7 * 86_400_000
  expect(sceneFor(0, moonAt(now)).window[0] === before[0]).toBe(false)
})

test('the almanac knows the moon and the seasons', () => {
  const off = (moon: number, phase: number) => Math.min(Math.abs(moon - phase), 1 - Math.abs(moon - phase)) * 29.53

  // The total solar eclipse of 12 August 2026 was a new moon. 24 December 2026 has a full one.
  expect(off(moonAt(Date.UTC(2026, 7, 12, 17, 37)), 0) < 0.8).toBe(true)
  expect(off(moonAt(Date.UTC(2026, 11, 24, 1, 28)), 0.5) < 0.8).toBe(true)
  expect([0, 2, 5, 8, 11].map(month => seasonAt(new Date(2026, month, 15).getTime()))).toEqual([0, 1, 2, 3, 0])
})
