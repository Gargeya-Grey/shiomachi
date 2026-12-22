import type { ThemeSound } from 'claude-code'

// Silent until the person presses the speaker in the session's title bar. Slow surf and a few water drops, in the old
// koto scale (D, E flat, G, A, B flat). A temple bell marks a finished answer.
export const SOUND: ThemeSound = {
  ambience: {
    layers: [
      { wave: 'brown', drone: true, gain: 0.3, filter: { type: 'lowpass', hz: 260, to: 620 }, tremolo: { hz: 0.08, depth: 0.55 } },
      { wave: 'pink', drone: true, gain: 0.07, pan: 0.35, filter: { type: 'bandpass', hz: 900, to: 1500 }, tremolo: { hz: 0.055, depth: 0.8 } },
      { wave: 'bell', notes: ['D5', 'Eb5', 'G5', 'A5', 'Bb5'], scatter: 0.05, gain: 0.05, pan: -0.3, release: 2.2 },
    ],
    reverb: 0.45,
  },
  cues: {
    send: { layers: [{ wave: 'sine', notes: ['A5'], glide: -7, gain: 0.16, release: 0.16 }], reverb: 0.3 },
    tool: { layers: [{ wave: 'triangle', notes: ['D6'], gain: 0.05, release: 0.04 }] },
    done: { layers: [{ wave: 'bell', notes: ['D3'], gain: 0.26, release: 3.4 }, { wave: 'sine', notes: ['D2'], gain: 0.16, attack: 0.02, release: 2.4 }], reverb: 0.4 },
    ask: { layers: [{ wave: 'triangle', notes: ['A4', 'Bb4'], step: 0.17, gain: 0.18, release: 0.7 }], reverb: 0.3 },
    error: { layers: [{ wave: 'sine', notes: ['G2'], glide: -3, gain: 0.26, release: 0.5 }] },
    compact: { layers: [{ wave: 'pink', gain: 0.1, attack: 0.25, release: 0.7, filter: { type: 'lowpass', hz: 1400, to: 300 } }] },
    click: { layers: [{ wave: 'triangle', notes: ['D4', 'Eb4', 'G4', 'A4', 'Bb4', 'D5'], gain: 0.13, release: 0.9 }], reverb: 0.35 },
  },
}
