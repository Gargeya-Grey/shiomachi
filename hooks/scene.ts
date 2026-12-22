import { shadowAt } from './almanac'
import { FALLEN, FLAKES, FRONT, LAND, PHONE, SNOW, WATER } from './pictures'

/** The three pictures that lie one on the other in a window, back to front, and the one a phone shows. */
export type Scene = { window: readonly [land: string, water: string, front: string]; phone: string }

// The moon moves on in sixtieths of its round, about half a day each, so the scene is not drawn again for less.
const STEPS = 60

let kept: { key: string; scene: Scene } | undefined

/** The scene for a season (0 winter to 3 autumn) and a moon (0 new, 0.5 full). It keeps the last one it made. */
export const sceneFor = (season: number, moon: number): Scene => {
  const step = Math.round(moon * STEPS) % STEPS
  const key = `${season} ${step}`
  if (kept?.key !== key) {
    const phase = step / STEPS
    const marks: Record<string, string> = {
      shadow: shadowAt(phase),
      glow: (0.37 - 0.21 * Math.cos(phase * 2 * Math.PI)).toFixed(2),
      snow: season === 0 ? SNOW : '',
      flake: FLAKES[season]!,
      fallen: FALLEN[season]!,
    }
    const fill = (picture: string) => picture.replace(/@(\w+)@/g, (_, mark: string) => marks[mark]!)
    kept = { key, scene: { window: [fill(LAND), WATER, fill(FRONT)], phone: fill(PHONE) } }
  }

  return kept.scene
}
