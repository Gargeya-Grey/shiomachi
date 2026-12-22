# Shiomachi

"Waiting for the tide." A theme mod for Claude Code in the Claude desktop app, with a dark and a light mode.

**Dark mode**

![Dark mode: an indigo sea at night. Vermilion gates climb a river into a huge moon with a hare in it, and two koi circle in the sky](docs/dark.jpg)

**Light mode**

![Light mode: the same sea at dawn. The gates climb into a red sun with a three-legged crow in it](docs/light.jpg)

The pictures show the scene alone. In the app, your conversation sits over the calm middle.

The sea climbs to the moon. A river rises out of the water, passes through a line of vermilion gates, and goes into a disc too large for the sky.

- **By day** it is dawn. The disc is the sun, with the three-legged crow in it. The water under the gate holds the night and its moon.
- **By night** it is deep indigo. The disc is the moon in tonight's real phase, with the hare that pounds rice. The water holds a dawn.
- Two koi circle in the sky as if it were a pond. A snow-capped mountain and a five-storey pagoda stand under them, a boat crosses the horizon, and seven geese fly for the disc.
- Paper lanterns float on the sea.
- Each season has its own snow, petals, fireflies or maple leaves (northern hemisphere).
- Each message you send hangs under a small gate beam.
- There is a quiet set of sounds, surf and a temple bell, for when the app's sounds are on.

The scene holds still: nothing moves, and nothing follows the pointer. It is drawn in vectors, so it is as sharp as the screen it is on. The middle of the window stays calm, so that words are easy to read.

## Composition

The scene is built on the golden section. The sea takes 38.2% of the height. The great gate is 0.618 of the disc's breadth. Up the river every gate, gap and bend is 0.618 of the one before, which makes the path a golden spiral seen from the side.

## Install

From a shell:

```
claude plugin install shiomachi --marketplace Gargeya-Grey/shiomachi
```

At the prompt of a terminal session:

```
/plugin install shiomachi --marketplace Gargeya-Grey/shiomachi
```

Answer `y` to add the marketplace, then pick a scope (user scope is first).

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Gargeya-Grey/shiomachi`, then Add plugin.

Then open a new session in the desktop app's Code tab. The theme follows the app's light or dark mode. A terminal does not draw it.

If you have another theme mod, turn it off first.

## Update

```
claude plugin marketplace update shiomachi
claude plugin update shiomachi@shiomachi
```

Then restart the app.

## Remove

```
claude plugin uninstall shiomachi@shiomachi
```

## Files

- `hooks/register.tsx` sets the theme and hands the app its pictures.
- `hooks/palette.ts` holds the colors, and `hooks/sound.ts` the sounds.
- `hooks/almanac.ts` works out the moon's phase and the season.
- `hooks/scene.ts` fills the pictures in for a season and a moon.
- `hooks/pictures.ts` holds the pictures. It is generated: run `node tools/scene.mjs`.
- `tools/` draws the scene: `scene.mjs` the whole, `gate.mjs` the gate, `sea.mjs` the water, `pen.mjs` the drawing tools.

A window gets three pictures, one on the other: the land, the water's face, and all that stands before it. The app leaves a picture blank past 131,072 characters, and one picture had no room for all the detail. A phone gets one picture with fewer lines on the water.

After a change, run `claude plugin validate .` and `claude plugin test .`. Then run `node tools/look.mjs <folder>`: it draws the scene as the app does, by night and by day, at the size of a real window. Judge it there.

## Stipple

This repository held an earlier theme, Stipple. Its last version is at commit [`56ff269`](https://github.com/Gargeya-Grey/shiomachi/tree/56ff269).

## License

MIT, in [LICENSE](LICENSE). The license does not cover `hooks/make-colors.js` and `hooks/make-colors.d.ts`. Those two files come unchanged from the plugin-authoring skill of Claude Code, which tells mod authors to copy them in.
