const DAY = 86_400_000
// A new moon, 6 January 2000 at 18:14 UTC, and the mean days from one to the next.
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14)
const LUNATION = 29.530588853

/** Where the moon is in its round: 0 new, 0.5 full. Right to within about half a day. */
export const moonAt = (ms: number): number => {
  const rounds = (ms - NEW_MOON) / DAY / LUNATION

  return rounds - Math.floor(rounds)
}

/** The northern season: 0 winter from December, 1 spring, 2 summer, 3 autumn. */
export const seasonAt = (ms: number): number => Math.floor(((new Date(ms).getMonth() + 1) % 12) / 3)

/** The part of the moon's face that has no light tonight, as markup on a disc of radius 1000. */
export const shadowAt = (moon: number): string => {
  const c = Math.cos(moon * 2 * Math.PI)
  const isWaxing = moon < 0.5
  const sweep = c < 0 === isWaxing ? 1 : 0

  return `<g clip-path="url(#disc)"><path fill="#242c50" opacity=".94" filter="url(#blur30)" d="M0-1040A1040 1040 0 0 ${isWaxing ? 0 : 1} 0 1040A${Math.round(Math.abs(c) * 1000)} 1040 0 0 ${sweep} 0-1040z"/></g>`
}
