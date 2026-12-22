import type { ThemeColors } from 'claude-code'

import { makeColors } from './make-colors.js'

// Dawn mist by day, deep indigo by night, and the gate's vermilion as the one strong colour. Danger is a crimson
// (beni), so that it never reads as the accent. Success is a blue-green (asagi), so that little on screen is green.
const { theme, problems } = makeColors({
  label: 'Shiomachi',
  light: {
    gray: {
      anchors: {
        'surface-0': '#DFE2EB',
        'surface-1': '#E7E9F0',
        'surface-2': '#F0F1F5',
        'text-primary': '#151A31',
        'text-secondary': '#343B57',
        'text-muted': '#4C5370',
      },
    },
    // makeColors sets a role's lightness itself. The stops named here deepen the fills and keep the tints visible on
    // surfaces darker than the app's own.
    roles: {
      accent: { seed: '#C8391C', fillShade: 600, stops: { '50': '#F3DFDC', '100': '#F6DAD3', '250': '#DE8B76', '600': '#AE2F18', '700': '#8E2310' } },
      danger: { seed: '#B01E5A', stops: { '100': '#EFCBD9' } },
      success: { seed: '#1F6F78', stops: { '100': '#BFDADD' } },
      warning: { seed: '#8F5F08', stops: { '100': '#EBD6A2', '200': '#DFA62A', '250': '#D09512' } },
      pro: { seed: '#6A57A8', stops: { '100': '#DAD3EC' } },
    },
    git: { added: '#1F6F68', removed: '#B01E5A', modified: '#84640F', merged: '#6F55B5', closed: '#C22A2A', conflicting: '#A34C12', draft: '#5E6377' },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#10152A',
        'surface-1': '#151B32',
        'surface-2': '#1B223B',
        'surface-3': '#212944',
        'text-primary': '#E8E5DC',
        'text-secondary': '#C4C5CF',
        'text-muted': '#A3A8BC',
      },
    },
    roles: {
      accent: { seed: '#EE6A43', fillShade: 600, stops: { '600': '#C24123', '700': '#A03018' } },
      danger: '#E77BA0',
      success: '#6DB5AE',
      warning: '#DDB062',
      pro: '#A9A0DC',
    },
    git: { added: '#6DB5AE', removed: '#EC87A9', modified: '#DDB062', merged: '#B3A6EE', closed: '#F08078', conflicting: '#EE8F58', draft: '#A3A8BC' },
  },
})

export const COLORS: ThemeColors = theme
export const UNPAINTED = problems.find(line => line.startsWith("Desktop won't paint"))
