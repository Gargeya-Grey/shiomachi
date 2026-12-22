import type { Register, ThemeSetArgs, ThemeStyle } from 'claude-code'

import { moonAt, seasonAt } from './almanac'
import { COLORS, UNPAINTED } from './palette'
import { sceneFor } from './scene'
import { SOUND } from './sound'

const SCENE = 'shiomachi'
const SAYS = 'A vermilion gate standing in the sea, a snow-capped mountain far behind it'

// Each message the person sends hangs under a small gate beam. The corners hold its upturned ends. The beam's red
// is one raw colour, because it has to stand 3:1 from the words in both modes.
const STYLE: ThemeStyle = {
  UserMessage: {
    color: 'text-primary',
    backgroundColor: 'surface-2',
    paddingTop: 23,
    paddingBottom: 12,
    paddingX: 20,
    fill: {
      vector: {
        viewBox: [96, 64],
        slice: [18, 28, 14, 28],
        paths: [
          { d: 'M5 10H91V52A11 11 0 0 1 80 63H16A11 11 0 0 1 5 52Z', color: 'surface-2' },
          { d: 'M0 0C8 5 17 7 28 7H68C79 7 88 5 96 0L94 6.5C87 10.5 79 12 68 12H28C17 12 9 10.5 2 6.5Z', color: '#C4412A' },
        ],
      },
    },
  },
}

const PLAIN: ThemeSetArgs = { colors: COLORS, backdrop: { scene: SCENE, glass: { blur: 14, opacity: 0.45 } } }

export const register: Register = on => {
  // The scene holds still. Only the season and tonight's moon change it.
  let now = sceneFor(0, 0.5)

  on('session.start', async ($, e, next) => {
    const ms = await $.clock.now()
    now = sceneFor(seasonAt(ms), moonAt(ms))
    if (UNPAINTED !== undefined) {
      $.ui.toast(UNPAINTED)
    }

    let set
    try {
      set = await $.theme.set({ ...PLAIN, sound: SOUND, style: STYLE })
    } catch (error) {
      // A build that takes no sound or style refuses the whole theme.
      $.ui.log(String(error))
      set = await $.theme.set(PLAIN)
    }
    if (!set.isDrawn) {
      // A terminal session draws no theme. That is no news to the person, so it goes to the log.
      $.ui.log(set.reason)
    }

    return next(e)
  })

  // A session left open for days gets the new moon and the new season with the next message.
  on('turn.start', async ($, e, next) => {
    const ms = await $.clock.now()
    const latest = sceneFor(seasonAt(ms), moonAt(ms))
    if (latest !== now) {
      now = latest
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE) {
      return next(e)
    }

    const { Box, Svg } = $.ui.resolve(e)
    if (e.surface === 'mobile') {
      return <Svg source={now.phone} alt={SAYS} isInteractive />
    }

    // Each picture fills the window. The app lays them one on the other, and draws them at the screen's own sharpness.
    const [land, water, front] = now.window

    return (
      <Box>
        <Svg source={land} alt={SAYS} isInteractive />
        <Svg source={water} alt="" isInteractive />
        <Svg source={front} alt="" isInteractive />
      </Box>
    )
  })
}
