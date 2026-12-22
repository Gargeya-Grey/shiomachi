// Draws the scene and writes it to hooks/pictures.ts: run `node tools/scene.mjs` after a change here. It takes about
// fifteen seconds, most of it the water.
// One unit is a thousandth of the disc's radius in every part but the small ones. y points down from the horizon.
import { writeFileSync } from 'node:fs'
import { shadowAt } from '../hooks/almanac.ts'
import { tighten, nearby, G, mix, clamp, smooth, hash, noise, weave, oval, joined, outlines, span, area, thin, ring, straight, curve, num } from './pen.mjs'
import { gate, snow, gateShape } from './gate.mjs'
import { drawWater, swellAt, chopAt } from './sea.mjs'

const PI = Math.PI
// Points in a unit, in the window the scene was composed in: 2527 by 1455.
const PT = 0.277905, WIDE = 2527
const GX = -809, WATER = 353, GW = 1236
const report = {}
const keep = (name, s) => { report[name] = (report[name] || 0) + s.length; return s }

// ---- Colours: by day, by night ----
const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')
const tones = new Map()
const rule = (name, prop, day, night, more = '') => { tones.set(name, `.${name}{${prop}:light-dark(${hex(day)},${hex(night)})${more}}`); return name }
const fill = (name, day, night, more) => rule(name, 'fill', day, night, more && ';' + more)
const line = (name, day, night, width, more = '') => rule(name, 'stroke', day, night, `;stroke-width:${width};fill:none${more && ';' + more}`)
let stops = 0
const seen = new Map()
const stop = (at, day, night, alpha) => {
  const key = hex(day) + hex(night)
  if (!seen.has(key)) { seen.set(key, 's' + (stops++).toString(36)); rule(seen.get(key), 'stop-color', day, night) }
  return `<stop offset="${num(at, 3)}" class="${seen.get(key)}"${alpha === undefined ? '' : ` stop-opacity="${num(alpha, 3)}"`}/>`
}
const down = (id, list, more = '') => `<linearGradient id="${id}" x2="0" y2="1"${more}>${list.map(s => stop(...s)).join('')}</linearGradient>`
const inUnits = (y1, y2) => ` gradientUnits="userSpaceOnUse" y1="${y1}" y2="${y2}"`
const downAt = (id, y1, y2, list) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x2="0" y1="${y1}" y2="${y2}">${list.map(s => stop(...s)).join('')}</linearGradient>`
const round = (id, list, more = '') => `<radialGradient id="${id}"${more}>${list.map(s => stop(...s)).join('')}</radialGradient>`
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
const P = (c, d, more = '') => d ? `<path class="${c}" d="${d}"${more}/>` : ''
const loops = (list, far, least, smoothly = true) => list.filter(o => o.isLoop && area(o.line) > least).map(o => (smoothly ? curve : straight)(ring(o.line, far))).join('')

// ---- The sky ----
const dawn = up => mix3(mix3([0.957, 0.79, 0.725], [0.902, 0.858, 0.885], smooth(0, 0.2, up)), [0.874, 0.886, 0.922], smooth(0.14, 0.44, up))
const dusk = up => mix3(mix3([0.212, 0.243, 0.42], [0.106, 0.137, 0.267], smooth(0, 0.22, up)), [0.063, 0.082, 0.165], smooth(0.12, 0.5, up))
const sky = (up, isDay) => mix3(isDay ? dawn(up) : dusk(up), isDay ? [0.69, 0.75, 0.872] : [0.035, 0.047, 0.106], smooth(0.7, 1.02, up))
const MIST = [[0.95, 0.835, 0.805], [0.212, 0.25, 0.42]]
let defs = down('sky', [1, 0.9, 0.81, 0.7, 0.46, 0.35, 0.24, 0.16, 0.08, 0].map(up => [1 - up, sky(up, true), sky(up, false)]))

const starry = () => {
  const by = [[], [], []]; let cross = ''
  for (let i = 0; i < 230; i++) {
    const x = Math.round(-9200 * hash(i, 1.7)), up = 0.1 + 0.9 * hash(i, 4.1), y = Math.round(-3236 * up), r = hash(i, 8.3)
    if (hash(i, 9.9) > smooth(0.08, 0.42, up) || Math.hypot(x + 618, y + 2000) < 1230) continue
    by[r < 0.55 ? 0 : r < 0.88 ? 1 : 2].push([x, y])
    if (r > 0.94) { const l = Math.round(16 + 260 * (r - 0.94)); cross += `M${x - l} ${y}q${l} 0 ${l} ${-l}q0 ${l} ${l} ${l}q${-l} 0 ${-l} ${l}q0 ${-l} ${-l} ${-l}z` }
  }
  return by.map((list, i) => `<path stroke-width="${[3, 5, 7.5][i]}" opacity="${[0.5, 0.7, 0.9][i]}" d="${nearby(list.map(([x, y]) => `M${x} ${y}h0`))}"/>`).join('') + `<path fill="#d9dcf0" stroke="none" opacity=".85" d="${cross}"/>`
}

// ---- The disc ----
// Small waves drawn the old way: each scale shows what the ones in front of it leave.
const scales = (() => {
  const R = 118, front = [[R, R / 2], [-R, R / 2], [0, R]]
  let d = ''
  const arc = (cx, cy) => {
    for (const k of [0.97, 0.76, 0.55, 0.34]) {
      const r = R * k; let a = 0
      while (a < PI && front.every(([x, y]) => Math.hypot(Math.sin(a) * r - x, -Math.cos(a) * r - y) > R * 0.985)) a += 0.01
      if (a > 0.05) d += `M${num(cx - Math.sin(a) * r, 1)} ${num(cy - Math.cos(a) * r, 1)}A${num(r, 1)} ${num(r, 1)} 0 ${a > PI / 2 ? 1 : 0} 1 ${num(cx + Math.sin(a) * r, 1)} ${num(cy - Math.cos(a) * r, 1)}`
    }
  }
  for (const [x, y] of [[0, R], [2 * R, R], [R, R / 2], [R, R * 1.5], [0, 2 * R], [2 * R, 2 * R]]) arc(x, y)
  return `<path id="scales" fill="none" d="${d}"/><pattern id="moonWaves" patternUnits="userSpaceOnUse" width="${2 * R}" height="${R}"><use href="#scales" stroke="#a08f84" stroke-width="2.6"/></pattern><pattern id="sunWaves" patternUnits="userSpaceOnUse" width="${2 * R}" height="${R}"><use href="#scales" stroke="#9e2b29" stroke-width="2.6"/></pattern>`
})()
const inDisc = (n, f, level = 0) => outlines((i, j) => f(i / n * 2 - 1, 1 - j / n * 2), n, n, level, (x, y) => [(x / n * 2 - 1) * 1000, (y / n * 2 - 1) * 1000])
const hareAt = (x, y) => {
  const hx = (x - 0.17) / 0.86, hy = (y + 0.02) / 0.86
  const rough = 0.02 * (noise(x * 13 + 40, y * 13 + 40) - 0.5) + 0.012 * (noise(x * 41 + 90, y * 41 + 90) - 0.5)
  let h = oval(hx, hy, 0.17, -0.2, 0.29, 0.25, -0.15)
  for (const [k, ...o] of [[0.1, -0.02, 0, 0.15, 0.24, 0.45], [0.05, -0.15, 0.24, 0.15, 0.108, 0.3], [0.02, 0.005, 0.51, 0.215, 0.04, 1.12], [0.02, 0.085, 0.455, 0.205, 0.038, 0.86], [0.02, 0.47, -0.16, 0.062, 0.055, 0], [0.03, 0.1, -0.445, 0.22, 0.042, 0], [0.03, -0.24, 0.045, 0.17, 0.034, -0.12]]) h = joined(h, oval(hx, hy, ...o), k)
  const mallet = Math.max(Math.abs(hx + 0.4) - 0.026 - 0.024 * smooth(0.1, 0.24, Math.abs(hy - 0.04)), Math.abs(hy - 0.04) - 0.31)
  const mortar = Math.max(Math.abs(hx + 0.4) - 0.1 - 0.75 * (hy + 0.44) ** 2 * 6, Math.abs(hy + 0.43) - 0.125)
  h = Math.min(h, mallet, mortar)
  return -(Math.max(h, 0.016 - Math.hypot(hx + 0.185, hy - 0.265)) + rough)
}
const feathers = []
const crowAt = (() => {
  const plain = []
  for (let i = 0; i < 5; i++) { const fan = -1.12 - 0.12 * (i - 2), long = 0.185 - 0.012 * Math.abs(i - 2); plain.push([0.06 + Math.cos(fan) * long, -0.2 + Math.sin(fan) * long, long, 0.026, fan]); feathers.push([0.06, -0.2, fan, long * 2]) }
  for (let i = 0; i < 3; i++) {
    const lean = -2.3 + 0.3 * i, fx = -0.03 + Math.cos(lean) * 0.32, fy = -0.18 + Math.sin(lean) * 0.32
    plain.push([-0.03 + Math.cos(lean) * 0.16, -0.18 + Math.sin(lean) * 0.16, 0.17, 0.0135, lean])
    for (let j = -1; j < 2; j++) { const toe = lean + j * 0.8; plain.push([fx + Math.cos(toe) * 0.035, fy + Math.sin(toe) * 0.035, 0.048, 0.0095, toe]) }
  }
  const wing = []
  for (let i = 0; i < 9; i++) { const k = i / 8, way = -1.25 + 2 * k * k + 0.25 * k, long = 0.13 + 0.075 * k, ax = 0.1 + 0.44 * k, ay = 0.1 + 0.3 * Math.sqrt(k); wing.push([ax + Math.cos(way) * long, ay + Math.sin(way) * long, long * 1.08, 0.034 - 0.006 * k, way]); for (const s of [-1, 1]) feathers.push([0.01 + s * ax, ay, s > 0 ? way : PI - way, long * 2]) }
  return (x, y) => {
    const bx = (x - 0.05) / 0.8, by = (y - 0.02) / 0.8, wx = Math.abs(bx - 0.01)
    let c = oval(bx, by, 0.01, -0.03, 0.1, 0.25, 0.2)
    c = joined(c, oval(bx, by, -0.055, 0.235, 0.078, 0.072, 0), 0.07)
    c = joined(c, oval(bx, by, -0.155, 0.235, 0.075, 0.021, 0.22), 0.012)
    for (const o of plain) c = Math.min(c, oval(bx, by, ...o))
    c = joined(c, oval(wx, by, 0.2, 0.19, 0.2, 0.05, 0.62), 0.05)
    c = joined(c, oval(wx, by, 0.45, 0.35, 0.16, 0.036, 0.5), 0.03)
    for (const o of wing) c = Math.min(c, oval(wx, by, ...o))
    return -(c + 0.004 * (noise(x * 13 + 40, y * 13 + 40) - 0.5))
  }
})()
const hare = keep('hare', loops(inDisc(200, hareAt), 1.6, 300)), crow = keep('crow', loops(inDisc(300, crowAt), 1.1, 200))
// Fine cuts of light in both figures, as a woodblock leaves them.
const H1 = (x, y) => [((x * 0.86) + 0.17) * 1000, -((y * 0.86) - 0.02) * 1000], C1 = (x, y) => [(x * 0.8 + 0.05) * 1000, -(y * 0.8 + 0.02) * 1000]
const cutsHare = curve([H1(-0.06, 0.4), H1(-0.01, 0.52), H1(0.055, 0.63)], false) + curve([H1(0.04, 0.42), H1(0.12, 0.505), H1(0.18, 0.565)], false)
  + curve([H1(0.02, -0.4), H1(-0.02, -0.25), H1(0.06, -0.1), H1(0.2, -0.07), H1(0.32, -0.15), H1(0.36, -0.28)], false) + curve([H1(-0.13, 0.1), H1(-0.04, 0.04), H1(-0.02, -0.06)], false) + curve([H1(-0.24, 0.2), H1(-0.2, 0.185), H1(-0.17, 0.2)], false)
  + [0, 1, 2, 3, 4, 5].map(i => curve([H1(0.16 + 0.04 * i, 0.0 - 0.012 * i * i / 3), H1(0.185 + 0.04 * i, -0.02 - 0.012 * i * i / 3), H1(0.2 + 0.042 * i, -0.05 - 0.014 * i * i / 3)], false)).join('')
  + curve([H1(-0.49, -0.35), H1(-0.4, -0.365), H1(-0.31, -0.35)], false) + curve([H1(-0.47, -0.375), H1(-0.4, -0.39), H1(-0.33, -0.375)], false) + curve([H1(-0.43, 0.3), H1(-0.4, 0.29), H1(-0.37, 0.3)], false) + curve([H1(-0.43, -0.2), H1(-0.4, -0.21), H1(-0.37, -0.2)], false)
const cutsCrow = feathers.map(([x, y, a, l]) => straight([0.3, 0.92].map(t => C1(x + Math.cos(a) * l * t, y + Math.sin(a) * l * t)), false)).join('') + curve([C1(-0.06, 0.13), C1(0, 0.08), C1(0.06, 0.1)], false) + curve([C1(-0.05, 0.05), C1(0.01, 0), C1(0.07, 0.03)], false) + curve([C1(-0.03, -0.04), C1(0.02, -0.09), C1(0.07, -0.05)], false)
const seasAt = (x, y) => Math.min(noise(x * 2.3 + 5, y * 2.3 + 8) * 0.7 + noise(x * 6 + 60, y * 6 + 60) * 0.3, 1.5 - Math.hypot(x, y))
const seas = [0.5, 0.58].map(level => { const list = inDisc(110, (x, y) => Math.min(seasAt(x, y) - level, 1 - Math.hypot(x, y))); return loops(list, 4, 900) })
keep('seas', seas.join(''))
fill('hare', [0.66, 0.6, 0.56], [0.66, 0.6, 0.56]); fill('crow', [0.62, 0.17, 0.16], [0.62, 0.17, 0.16])
const LIT = [0.965, 0.93, 0.82]
defs += scales + round('lit', [[0.5, LIT, LIT], [0.8, [0.945, 0.905, 0.79], [0.945, 0.905, 0.79]], [1, [0.905, 0.86, 0.745], [0.905, 0.86, 0.745]]])
  + down('sun', [[0.05, [0.882, 0.39, 0.28], [0.882, 0.39, 0.28]], [0.5, [0.93, 0.555, 0.43], [0.93, 0.555, 0.43]], [0.92, [0.965, 0.72, 0.6], [0.965, 0.72, 0.6]]])
const moonArt = `<g id="hareMoon"><circle r="1000" fill="url(#lit)"/><path fill="#ded1b5" opacity=".42" d="${seas[0]}"/><path fill="#d6c7a9" opacity=".4" d="${seas[1]}"/><circle r="1000" fill="url(#moonWaves)" opacity=".36"/><path fill="#a8998f" opacity=".84" fill-rule="evenodd" d="${hare}"/><path stroke="#eee3c9" stroke-width="7" opacity=".75" fill="none" stroke-linecap="round" d="${cutsHare}"/>@shadow@</g>`
const sunArt = `<g id="crowSun"><circle r="1000" fill="url(#sun)"/><circle r="1000" fill="url(#sunWaves)" opacity=".3"/><path fill="#9e2b29" opacity=".74" fill-rule="evenodd" d="${crow}"/><path stroke="#e98a6c" stroke-width="4.5" opacity=".7" fill="none" stroke-linecap="round" d="${cutsCrow}"/></g>`
// The halo lets go as a glow does, by a like share for each step out.
const halo = [0.417, 0.455, 0.5, 0.56, 0.64, 0.76, 1].map(t => { const far = t * 2.4 - 1; return [t, [0.976, 0.79, 0.705], [0.5, 0.53, 0.69], Math.exp(-Math.max(far, 0) / 0.382) * (1 - smooth(0.75, 1, t))] })
defs += round('halo', halo) + round('door', [[0, [1, 0.97, 0.88], [1, 0.95, 0.82], 0.95], [0.2, [1, 0.97, 0.88], [1, 0.95, 0.82], 0.55], [0.5, [1, 0.95, 0.85], [1, 0.9, 0.75], 0.18], [1, [1, 0.95, 0.85], [1, 0.9, 0.75], 0]])

// ---- The river ----
const door = -618 - 500
const river = left => ({ x: door + (GX - door) * left * Math.cos(Math.log(left) / Math.log(G) * PI), y: -2000 * (1 - left), half: GW * (0.105 * left + 0.09 * left ** 4) * 0.92 })
const TOP = 4.1
const onRiver = (across, t) => { const left = Math.exp(-t), r = river(left); return [r.x + across * r.half, r.y] }
const silkAt = (across, t) => weave(across * 0.1 + 0.4, (0.4 + t * 1.5 - 2.7) * 0.24).x
const silk2At = (across, t) => weave(across * 0.17 + silkAt(across, t) * 0.12, (0.4 + t * 1.5 - 2.7) * 0.4 + 0.5).x
const NA = 26, NT = 300
const riverGrid = (f, level, shut) => outlines((i, j) => f(i / NA * 2 - 1, j / NT * TOP), NA, NT, level, (x, y) => onRiver((x / NA * 2 - 1) * 0.94, y / NT * TOP), shut)
const bank = (from, to) => { const a = [], b = []; for (let i = 0; i <= 60; i++) { const t = i / 60 * TOP, w = 0.03 * (noise(i * 0.9, from * 7 + 20) - 0.5); a.push(onRiver(from + w, t)); b.unshift(onRiver(to + w * 1.6, t)) } return [...a, ...b] }
const ribbon = straight(ring(bank(-0.97, 0.97), 1))
let silkLines = ''
const silkField = (a, t) => silk2At(a, t) * 7 + a * 1.2
for (let level = -1; level <= 8; level++) for (const o of riverGrid(silkField, level, false)) if (span(o.line) > 26) silkLines += curve(o.isLoop ? ring(o.line, 1.4) : thin(o.line, 1.4), o.isLoop)
const pales = [0.44, 0.54, 0.64].map(level => loops(riverGrid(silkAt, level, true), 1.6, 120))
const foam = [[-0.99, -0.87], [0.87, 0.99]].map(([a, b]) => straight(ring(bank(a, b), 1.2))).join('')
keep('river', ribbon + silkLines + pales.join('') + foam)
fill('deep', [0.66, 0.76, 0.875], [0.24, 0.31, 0.58]); fill('pale', [0.955, 0.965, 0.985], [0.66, 0.74, 0.95]); line('silk', [0.36, 0.46, 0.66], [0.9, 0.93, 1], 3.4); fill('foam', [1, 1, 1], [1, 1, 1])
fill('spill', [0.985, 0.955, 0.95], [0.42, 0.5, 0.78])
const riverArt = `<path class="spill" opacity=".5" filter="url(#soft)" d="${straight(thin(bank(-1.7, 1.7), 6))}"/>` + P('deep', ribbon) + pales.map(d => P('pale', d, ' opacity=".34" fill-rule="evenodd"')).join('') + P('silk', silkLines, ' opacity=".6"') + P('foam', foam, ' opacity=".82"')

// ---- The land ----
const TALL = 1455 // The height of that same window, in points.
const hills = (base, high, fx, fy, off, right) => { const a = []; for (let u = -9300; u <= 100; u += 75) { const x = WIDE + u * PT; a.push([u, -(TALL * (base + high * weave(x * fx + off, fy).x) + TALL * right * smooth(1734, 2527, x)) / PT]) } return curve([[-9300, 40], ...thin(a, 1.5), [100, 40]]) }
const far = hills(0.012, 0.062, 0.00083, 0.62, 0.52, 0.02), near = hills(0.006, 0.085, 0.00062, 0.31, 0, 0.035)
keep('hills', far + near)
const HI = [[0.64, 0.705, 0.82], [0.09, 0.122, 0.25]], WOOD = [[0.4, 0.483, 0.64], [0.043, 0.059, 0.14]]
defs += downAt('far', -430, 0, [[0, mix3([0.874, 0.86, 0.9], HI[0], 0.42), mix3([0.12, 0.155, 0.3], HI[1], 0.3)], [0.8, ...MIST]]) + downAt('near', -366, 30, [[0, ...HI], [0.35, mix3(HI[0], MIST[0], 0.25), mix3(HI[1], MIST[1], 0.25)], [1, ...MIST]])
  + downAt('wood', -240, 0, [[0, ...WOOD], [0.45, mix3(WOOD[0], MIST[0], 0.18), mix3(WOOD[1], MIST[1], 0.18)], [1, mix3(WOOD[0], MIST[0], 0.82), mix3(WOOD[1], MIST[1], 0.8)]])
  + down('haze', [[0, ...MIST, 0], [0.6, ...MIST, 0.55], [1, ...MIST, 0.9]])
// A shore of cedars: each a narrow spire with two or three broken steps.
const shore = (from, to, high, seed, size) => {
  const a = [[from, 30], [from, 0]]
  let i = 0
  for (let u = from; u < to; i++) {
    const wide = size * (9 + 13 * hash(i, seed)), y = -high(u + wide / 2), tall = size * (16 + 34 * hash(i, seed + 3) ** 1.6) * (0.2 + 0.8 * smooth(0, 80, -y))
    if (y < -3) a.push([u, y], [u + wide * 0.32, y - tall * 0.52], [u + wide * 0.5, y - tall], [u + wide * 0.7, y - tall * 0.44])
    else a.push([u, 0])
    u += wide
  }
  return straight([...a, [to, 0], [to, 30]])
}
const leftHigh = u => (TALL * 0.045 * smooth(683, 250, 557 + u * PT) - 7) / PT + 26 * noise(u / 90 + 50, 7), rightHigh = u => (TALL * 0.07 * smooth(2527 - 451, 2602, 2527 + u * PT) - 7) / PT + 26 * noise(u / 90 + 90, 9)
const shoreL = shore(-2300, 470, leftHigh, 3, 0.95), shoreR = shore(-1620, 60, rightHigh, 5, 1.35), backL = shore(-2300, 640, u => leftHigh(u) + 30 + 30 * noise(u / 160 + 20, 3), 11, 1.7)
keep('shore', shoreL + shoreR + backL)
// A pagoda of five storeys stands among the cedars, and its windows are lit by night.
const PAGODA = -640
const pagoda = (() => {
  const foot = -leftHigh(PAGODA) + 26; let d = '', lights = ''
  for (let i = 0; i < 5; i++) {
    const y = foot - 36 * i, w = 47 - 4.6 * i, b = w * 0.52, f = v => num(v, 1)
    d += `M${f(PAGODA - b)} ${f(y)}v-24h${f(2 * b)}v24zM${f(PAGODA - w)} ${f(y - 23)}q${f(w * 0.36)} -3 ${f(w * 0.56)} -15h${f(w * 0.88)}q${f(w * 0.2)} 12 ${f(w * 0.56)} 15l-3 4q${f(-w)} -7 ${f(-2 * w + 6)} 0z`
    for (const k of [-0.52, 0, 0.52]) lights += `M${f(PAGODA + b * k - 3)} ${f(y - 5)}h6v-11h-6z`
  }
  const top = foot - 182
  d += `M${PAGODA - 3} ${num(top + 6, 1)}h6v-66h-6z` + [0, 1, 2, 3, 4, 5].map(i => `M${PAGODA - 9 + i} ${num(top - 6 - 8 * i, 1)}h${18 - 2 * i}v3h${2 * i - 18}z`).join('')
  return { d, lights, foot }
})()
keep('pagoda', pagoda.d + pagoda.lights)
fill('window', [1, 0.86, 0.66], [1, 0.76, 0.44])
// Geese come down over the bay in a line.
const geese = [0, 1, 2, 3, 4, 5, 6].map(i => { const x = Math.round(-2230 + 78 * i + 26 * hash(i, 31)), y = Math.round(-1330 + 40 * i + 34 * hash(i, 32)), w = Math.round(20 + 5 * hash(i, 33)), k = Math.round(9 + 9 * hash(i, 34)); return `M${x - w} ${y - k}q${Math.round(w * 0.7)} ${-3} ${w} ${k}q${Math.round(w * 0.36)} ${-k - 3} ${w} ${-k + 3}q${Math.round(-w * 0.62)} 2 ${Math.round(-w * 0.8)} ${k + 1}l${Math.round(-w * 0.1)} 5l${Math.round(-w * 0.34)} -4q${Math.round(-w * 0.2)} ${-k + 2} ${Math.round(-w * 0.76)} ${-k - 2}z` }).join('')
fill('geese', [0.4, 0.46, 0.64], [0.5, 0.55, 0.76])

// ---- The mountain ----
const PEAK = 0.146 * TALL / PT
const coneAt = (x, w) => { const f = Math.abs(x) / (0.0618 * TALL / PT); return Math.min(PEAK * 1.066 / (1 + f * Math.sqrt(f + 0.02)), PEAK + w) }
const gullyAt = (x, rise) => weave((x / Math.max(PEAK * 1.23 - rise, 29)) * 0.42, rise * PT * 0.0016)
const MX = 1300, coneLine = []
for (let x = -MX; x <= MX; x += Math.abs(x) < 220 ? 9 : 34) coneLine.push([x, -coneAt(x, 14 * noise(x * 0.05 + 30, 2) - 4)])
const cone = straight([[-MX, 20], ...thin(coneLine, 1), [MX, 20]])
const onCone = (nx, ny, half, low, high, f, far, least) => loops(outlines((i, j) => { const x = (i / nx * 2 - 1) * half, rise = mix(high, low, j / ny); return Math.min(f(x, rise), (coneAt(x, 8) - rise) * 0.02) }, nx, ny, 0, (x, y) => [(x / nx * 2 - 1) * half, -mix(high, low, y / ny)]), far, least)
const snowLine = g => PEAK * (0.6 + 0.2 * g.z + 0.08 * g.w)
const cap = onCone(230, 130, 230, PEAK * 0.56, PEAK + 8, (x, r) => (r - snowLine(gullyAt(x, r))) * 0.02, 1.1, 24)
const lee = (level, by) => (x, r) => { const g = gullyAt(x, r); return (g.w * 0.4 + g.z * 0.6 - level) * 3 + Math.min(0, x / Math.max(PEAK * 1.23 - r, 29) + by) * 2 }
const gullies = onCone(300, 150, 620, 150, PEAK, (x, r) => r < snowLine(gullyAt(x, r)) ? lee(0.5, 0.1)(x, r) : -1, 1.6, 90)
const capLee = onCone(230, 130, 230, PEAK * 0.56, PEAK + 8, (x, r) => r > snowLine(gullyAt(x, r)) + 3 ? lee(0.55, 0.02)(x, r) : -1, 1.3, 30)
// Ribs run down from the lip, ink on snow and snow on rock.
let ribs = ''
for (let i = 0; i < 34; i++) { const s = (i / 33 - 0.5) * 1.75 + 0.03 * (hash(i, 2) - 0.5), a = PEAK * (0.98 - 0.3 * hash(i, 5)), b = Math.max(a - PEAK * (0.1 + 0.3 * hash(i, 7)), 160), pts = []; for (let k = 0; k <= 5; k++) { const r = mix(a, b, k / 5); const x = s * (PEAK * 1.23 - r) * 0.62 + 5 * (noise(i * 3, k) - 0.5); if (r < coneAt(x, 0) - 6) pts.push([x, -r]) } if (pts.length > 3) ribs += curve(pts, false) }
keep('mountain', cone + cap + gullies + capLee + ribs)
const ROCK = [[0.69, 0.742, 0.848], [0.11, 0.145, 0.285]]
defs += downAt('rock', -PEAK, 0, [[0, mix3(ROCK[0], [0.6, 0.67, 0.81], 0.4), ROCK[1]], [0.45, ...ROCK], [1, ...MIST]]) + downAt('lee', -PEAK, -110, [[0, mix3(ROCK[0], [0.42, 0.5, 0.68], 0.62), [0.066, 0.092, 0.2]], [0.5, mix3(ROCK[0], [0.42, 0.5, 0.68], 0.45), [0.075, 0.1, 0.215], 0.85], [1, ...MIST, 0]])
fill('cap', [0.965, 0.965, 0.985], [0.345, 0.405, 0.6]); fill('capLee', [0.8, 0.83, 0.91], [0.235, 0.285, 0.47]); line('rib', [0.5, 0.57, 0.73], [0.2, 0.245, 0.42], 2.2, 'stroke-linecap:round')
const mountain = `<path fill="url(#rock)" d="${cone}"/><path fill="url(#lee)" fill-rule="evenodd" d="${gullies}"/>` + P('cap', cap, ' fill-rule="evenodd"') + P('capLee', capLee, ' fill-rule="evenodd"') + P('rib', ribs, ' opacity=".5"')

// ---- The sea ----
const water = drawWater()
for (const k in water) keep('sea ' + k, [water[k]].flat().join(''))
const seaTone = (v, isDay) => { const d = v / 2000; return isDay ? mix3(mix3([0.935, 0.79, 0.745], [0.812, 0.834, 0.894], smooth(0, 0.22, d)), [0.775, 0.816, 0.89], smooth(0.2, 0.9, d)) : mix3(mix3([0.16, 0.195, 0.35], [0.082, 0.11, 0.224], smooth(0, 0.25, d)), [0.05, 0.067, 0.147], smooth(0.2, 0.9, d)) }
defs += down('sea', [0, 0.07, 0.15, 0.24, 0.4, 0.65, 0.9].map(t => [t, seaTone(t * 2000, true), seaTone(t * 2000, false)]))
const INKLINE = [[0.54, 0.62, 0.79], [0.34, 0.4, 0.635]], WARM = [[0.6, 0.67, 0.88], [0.9, 0.7, 0.62]]
defs += downAt('flow', 0, 2000, [[0.015, ...INKLINE, 0], [0.1, ...INKLINE, 0.5], [1, ...INKLINE, 0.6]])
fill('crest', [0.93, 0.93, 0.955], [0.2, 0.245, 0.42]); fill('fleck', [0.985, 0.975, 0.97], [0.6, 0.615, 0.685]); line('ripple', [0.56, 0.64, 0.8], [0.34, 0.4, 0.62], 2.1); line('spark', [0.985, 0.975, 0.97], [0.62, 0.64, 0.74], 2.4, 'stroke-linecap:round')

// ---- What the water holds: the other half of the day ----
const pullAt = (u, v) => { const d = v / 2000; return ((swellAt(u, v) - 0.5) * (6 + 74 * d) + (chopAt(u, v).y - 0.5) * (3 + 34 * d)) / PT }
const CU = -7089
const mirrorHalf = 1700, mirror = (f, far, least) => loops(outlines((i, j) => { const x = (i / 260 * 2 - 1) * mirrorHalf, v = j / 150 * 640; return f(x + pullAt(CU + x, v) * 0.7, v / 0.8, x) }, 260, 150, 0, (x, y) => [(x / 260 * 2 - 1) * mirrorHalf, y / 150 * 640]), far, least)
const other = mirror((x, d) => (coneAt(x, 0) - d) * 0.02, 1.8, 120)
const otherCap = mirror((x, d) => { const fl = weave((x / Math.max(PEAK * 1.23 - d, 29)) * 0.42, 0.2); return Math.min(coneAt(x, 0) - d, d - PEAK * 0.64 + 126 * (fl.z - 0.5)) * 0.02 }, 1.5, 60)
let laps = ''
for (let i = 0; i < 60; i++) { const v = 90 + 500 * hash(i, 61), half = (() => { let x = 0; while (x < 1200 && coneAt(x, 0) > v / 0.8) x += 10; return x })(); const l = Math.min(20 + half * 0.5 * hash(i, 63), 60 + 90 * hash(i, 65)), x = (hash(i, 62) * 2 - 1) * half; laps += `M${Math.round(x - l / 2)} ${Math.round(v)}q${Math.round(l / 2)} ${Math.round(6 * (hash(i, 64) - 0.5))} ${Math.round(l)} 0` }
keep('mirror', other + otherCap + laps)
const OTHER = [[0.2, 0.245, 0.43], [0.6, 0.37, 0.42]]
defs += downAt('other', 0, 611, [0, 0.1, 0.2, 0.3, 0.42, 0.56, 0.72, 1].map(t => [t, ...OTHER, 0.8 * smooth(0, 0.62, t)])) + downAt('crests', 0, 300, [0.08, 0.3, 0.5, 0.7, 1].map(t => [t, [0.93, 0.93, 0.955], [0.2, 0.245, 0.42], smooth(0.08, 0.95, t)]))
fill('otherCap', [0.78, 0.82, 0.93], [0.94, 0.75, 0.7]); line('lap', [0.55, 0.62, 0.85], [0.93, 0.7, 0.62], 3, 'stroke-linecap:round')
const deepTone = d => [sky(0.1 + d * 0.8, false), mix3([0.66, 0.4, 0.42], [0.36, 0.3, 0.44], smooth(0.1, 0.6, d))]
defs += downAt('pool', 0, 1400, [0, 0.2, 0.45, 0.7].map(d => [d / 0.7, ...deepTone(d)]))
  + round('poolMask', [0, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map(t => [t, [1, 1, 1], [0.92, 0.92, 0.92], smooth(0, 0.8, 1 - t) * 0.84]))
  + round('otherGlow', [0.4, 0.5, 0.6, 0.75, 1].map(t => [t, [0.6, 0.63, 0.8], [0.95, 0.56, 0.42], 0.5 * Math.exp(-Math.max(t * 2.5 - 1, 0) * 1.5) * (1 - smooth(0.7, 1, t))]))
// The gate upside down, pulled into bands by the swell.
const S = 2000 * 0.618
const wet = (() => {
  const warp = ([x, h]) => { const v = WATER + (h - 0.0135) * S, d = (v - WATER) / S; return [GX + x * S - pullAt(GX + x * S, v) * (0.3 + 0.7 * smooth(0, 0.5, d)) * 0.92, v] }
  const poly = pts => { const out = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.03)); for (let k = 0; k < n; k++) out.push(warp([mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)])) } return straight(ring(out, 0.8)) }
  const box = (x, y, a, b) => poly([[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]]), both = l => l.flatMap(([x, ...r]) => [[x, ...r], [-x, ...r]]).map(b => box(...b)).join('')
  const lift = x => 0.6 * Math.abs(x) ** 3, beam = (y0, y1, a0, a1) => { const t = [], b = []; for (let i = -10; i <= 10; i++) { t.push([i / 10 * a1, y1 + lift(i / 10 * a1)]); b.unshift([i / 10 * a0, y0 + lift(i / 10 * a0)]) } return poly([...t, ...b]) }
  const sag = x => 0.437 + 0.62 * x * x, rope = (() => { const a = [], b = []; for (let i = -9; i <= 9; i++) { const x = i * 0.0293, f = 0.0185 * (1 - 9 * x * x) + 0.004; a.push([x, sag(x) + f]); b.unshift([x, sag(x) - f]) } return poly([...a, ...b]) })()
  let strands = ''; for (let i = -9; i <= 9; i++) { const x = i * 0.0275, f = 0.018 * (1 - 9 * x * x) + 0.003; strands += straight([warp([x - 0.011, sag(x) - f]), warp([x + 0.011, sag(x) + f])], false) }
  let papers = ''; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const px = (i - 1.5) * 0.125, x = px + ((j % 2) - 0.5) * 0.019 + (j - 1.5) * 0.0035, y = 0.425 + 0.62 * px * px - j * 0.026; papers += poly([[x - 0.0125, y], [x + 0.0125, y], [x + 0.006, y - 0.026], [x - 0.019, y - 0.026]]) }
  const pillars = [-1, 1].map(s => poly([[s * 0.292 - 0.0325, 0.0135], [s * 0.292 + 0.0325, 0.0135], [s * 0.273 + 0.0275, 0.64], [s * 0.273 - 0.0275, 0.64]])).join('')
  const red = pillars + both([[0.293, 0.262, 0.13, 0.0125], [0.293, 0.13, 0.13, 0.0105], [0.193, 0.1625, 0.0165, 0.149], [0.393, 0.1625, 0.0165, 0.149]]) + box(0, 0.51, 0.396, 0.0245) + beam(0.6385, 0.7305, 0.434, 0.49)
  const ink = both([[0.29, 0.042, 0.033, 0.0285], [0.193, 0.0285, 0.0165, 0.0155], [0.393, 0.0285, 0.0165, 0.0155], [0.193, 0.32, 0.026, 0.0095], [0.393, 0.32, 0.026, 0.0095]]) + box(0, 0.585, 0.041, 0.052) + beam(0.7305, 0.77, 0.49, 0.53)
  const gold = both([[0.391, 0.51, 0.006, 0.0245], [0.29, 0.092, 0.0345, 0.0045]]) + [-1, 1].map(s => poly(Array.from({ length: 10 }, (_, i) => [s * 0.277 + 0.0145 * Math.cos(i / 5 * PI), 0.51 + 0.0145 * Math.sin(i / 5 * PI)])) + poly([[s * 0.427, 0.6385 + lift(0.43)], [s * 0.4365, 0.6385 + lift(0.434)], [s * 0.4925, 0.7305 + lift(0.49)], [s * 0.481, 0.7305 + lift(0.48)]])).join('') + [-0.125, 0, 0.125].map(x => box(x, 0.4, 0.008, 0.032)).join('')
  const tablet = straight([warp([-0.035, 0.538]), warp([0.035, 0.538]), warp([0.035, 0.632]), warp([-0.035, 0.632])])
  const signs = [[[-0.0105, 0.6195], [-0.0108, 0.602], [-0.0167, 0.589]], [[-0.0105, 0.6195], [0.0105, 0.6203], [0.0118, 0.606], [0.0109, 0.5913]], [[-0.0095, 0.6105], [0.0092, 0.6105]], [[-0.0098, 0.6018], [0.0095, 0.6018]], [[-0.0115, 0.5765], [-0.0112, 0.5495]], [[-0.0115, 0.576], [0.011, 0.5767], [0.0112, 0.5495]], [[-0.0095, 0.5638], [0.009, 0.5642]], [[-0.0095, 0.5512], [0.0095, 0.5516]]].map(l => straight(l.map(warp), false)).join('')
  const shade = beam(0.6845, 0.6905, 0.45, 0.452) + box(0, 0.4925, 0.396, 0.007) + [-1, 1].map(s => poly([[s * 0.292 + 0.013, 0.07], [s * 0.292 + 0.0325, 0.07], [s * 0.273 + 0.0275, 0.632], [s * 0.273 + 0.011, 0.632]])).join('')
  return { red, ink, gold, tablet, signs, papers, rope, strands, shade }
})()
keep('wet', Object.values(wet).join(''))
const fadeWet = (id, day, night) => downAt(id, WATER, WATER + 0.8 * S, [0, 0.25, 0.5, 0.75, 1].map(t => [t, day, night, 0.84 * Math.exp(-t * 0.8 * 1.35)]))
defs += fadeWet('wetRed', [0.8, 0.23, 0.14], [0.76, 0.2, 0.13]) + fadeWet('wetInk', [0.12, 0.09, 0.2], [0.07, 0.05, 0.13]) + fadeWet('wetGold', [0.88, 0.68, 0.38], [0.85, 0.63, 0.34]) + fadeWet('wetPale', [0.9, 0.9, 0.95], [0.82, 0.8, 0.86])
const wetArt = `<path fill="url(#wetRed)" d="${wet.red}"/><path fill="url(#wetInk)" opacity=".4" d="${wet.shade}"/><path fill="url(#wetInk)" d="${wet.ink}"/><path fill="url(#wetGold)" d="${wet.gold}${wet.rope}"/><path stroke="url(#wetInk)" stroke-width="7" opacity=".7" d="${wet.strands}"/><path stroke="url(#wetGold)" stroke-width="6" fill="none" d="${wet.tablet}"/><path stroke="url(#wetGold)" stroke-width="5" fill="none" stroke-linecap="round" d="${wet.signs}"/><path fill="url(#wetPale)" d="${wet.papers}"/>`
// The river's mouth: pale water fans out from under it towards the gate, and breaks up as it goes.
const fan = (() => {
  const f = (u, v) => { const d = v / 2000; return 1 - Math.abs(u - GX + (swellAt(u, v) - 0.5) * 110) / (GW * (0.235 + 0.5 * d)) + (chopAt(u, v).x - 0.5) * 1.5 * smooth(0, 200, v) }
  const grid = (g, far, least) => loops(outlines((i, j) => g(GX - 700 + i * 1400 / 170, j / 130 * 660), 170, 130, 0, (x, y) => [GX - 700 + x * 1400 / 170, y / 130 * 660]), far, least)
  return { whole: grid(f, 6, 2500), dark: grid((u, v) => Math.min(f(u, v) - 0.08, (0.475 - chopAt(u, v).x) * 4), 4.5, 1500), light: grid((u, v) => Math.min(f(u, v) - 0.05, (chopAt(u, v).x - 0.6) * 4), 4.5, 1500) }
})()
keep('fan', fan.whole + fan.dark + fan.light)
defs += downAt('fan', 0, 660, [0, 0.25, 0.5, 0.75, 1].map(t => [t, [0.93, 0.95, 0.98], [0.5, 0.6, 0.88], 0.86 * (1 - smooth(0, 1, t))])) + downAt('fanDark', 0, 640, [[0, [0.72, 0.8, 0.9], [0.33, 0.42, 0.72], 0.8], [1, [0.72, 0.8, 0.9], [0.33, 0.42, 0.72], 0]])
const fanArt = `<g fill-rule="evenodd"><path fill="url(#fan)" d="${fan.whole}"/><path fill="url(#fanDark)" d="${fan.dark}"/><path fill="url(#fan)" opacity=".7" d="${fan.light}"/></g>`
const collars = [-0.393, -0.291, -0.193, 0.193, 0.291, 0.393].map((x, i) => [[56, 17], [92, 28]].slice(0, i % 3 === 1 ? 2 : 1).map(([a, b]) => `M${Math.round(GX + x * GW - a)} ${WATER}a${a} ${b} 0 0 0 ${2 * a} 0`).join('')).join('')
line('collar', [0.93, 0.95, 1], [0.93, 0.87, 0.86], 4.2, 'stroke-linecap:round')

// ---- The gates ----
const gates = () => {
  let o = ''
  for (let k = 5; k >= 1; k--) { const share = G ** k, r = river(share), size = GW * G * share / 2000; o += `<g transform="translate(${num(r.x, 1)} ${num(r.y + 2000 * size * 0.1, 1)}) scale(${num(size, 4)})"><use href="#gate"/><use href="#shape" class="veil" opacity="${num(mix(0.4, 0.1, (5 - k) / 4), 2)}"/></g>` }
  return o
}
const RED = [[[0.89, 0.4, 0.29], [0.92, 0.34, 0.17]], [[0.8, 0.2, 0.1], [0.66, 0.165, 0.115]]]
defs += downAt('red', -1440, 0, [[0, RED[1][0], RED[1][1]], [0.35, mix3(RED[1][0], [0.84, 0.23, 0.12], 0.6), [0.72, 0.19, 0.125]], [0.7, [0.82, 0.25, 0.145], [0.8, 0.24, 0.14]], [1, ...RED[0]]])
const INK = [[0.17, 0.125, 0.23], [0.05, 0.043, 0.09]], GOLD = [[0.9, 0.7, 0.36], [0.84, 0.63, 0.31]]
const across = (id, list) => `<linearGradient id="${id}">${list.map(s => stop(...s)).join('')}</linearGradient>`
defs += across('round', [[0, ...INK, 0.26], [0.14, ...INK, 0.02], [0.3, [1, 0.78, 0.6], [1, 0.68, 0.48], 0.2], [0.44, ...INK, 0], [0.75, ...INK, 0.34], [1, ...INK, 0.62]]) + across('post', [[0, ...INK, 0.16], [0.28, [1, 0.78, 0.6], [1, 0.68, 0.48], 0.24], [0.5, ...INK, 0.04], [1, ...INK, 0.58]])
tones.set('red', '.red{fill:url(#red)}')
fill('ink', ...INK); fill('shade', ...INK, 'opacity:.36'); fill('lit', [1, 0.72, 0.52], [1, 0.62, 0.42], 'opacity:.55'); line('grain', [0.42, 0.08, 0.07], [0.3, 0.05, 0.07], 2.4, 'opacity:.62')
fill('gold', ...GOLD); fill('goldDeep', [0.56, 0.38, 0.16], [0.5, 0.34, 0.15]); line('goldLine', [0.62, 0.43, 0.18], [0.54, 0.38, 0.17], 3); line('goldLine2', ...GOLD, 8, 'opacity:.9')
line('litLine', [1, 0.7, 0.5], [0.95, 0.5, 0.33], 4, 'opacity:.7'); line('brush', ...GOLD, 6.5, 'stroke-linecap:round;stroke-linejoin:round')
line('tile', [0.36, 0.33, 0.44], [0.2, 0.2, 0.3], 11, 'stroke-dasharray:19 3'); line('ridge', [0.55, 0.52, 0.6], [0.36, 0.38, 0.48], 8)
fill('straw', [0.86, 0.68, 0.37], [0.8, 0.61, 0.32]); line('strawFine', [0.6, 0.42, 0.2], [0.5, 0.35, 0.17], 2.4); line('strawTwist', [0.33, 0.22, 0.16], [0.2, 0.13, 0.11], 6, 'stroke-linecap:round')
fill('paper', [0.985, 0.975, 0.965], [0.83, 0.85, 0.92]); rule('edged', 'stroke', ...INK, ';stroke-width:3.4;stroke-linejoin:round'); fill('foldShade', [0.72, 0.72, 0.8], [0.56, 0.58, 0.7], 'opacity:.8')
fill('snow', [0.985, 0.985, 0.995], [0.74, 0.8, 0.93]); fill('snowShade', [0.8, 0.85, 0.94], [0.52, 0.59, 0.78], 'opacity:.55'); fill('veil', [0.95, 0.66, 0.55], [0.66, 0.62, 0.62])

// ---- The koi ----
const koi = (id, turn) => {
  const wave = u => Math.sin(u * 5.2 - 90 + id * 2) * 0.034 * smooth(0.15, 1.1, u)
  const put = ([u, v]) => { const a = (0.5 - u) / 0.44, r = v - wave(u) + 0.4, along = r * Math.sin(a), out = r * Math.cos(a) - 0.4; return [(Math.cos(turn) * (0.4 + out) - along * Math.sin(turn)) * 1000, -(Math.sin(turn) * (0.45 + out) + along * Math.cos(turn)) * 1000] }
  const width = u => u < 0.33 ? 0.108 * Math.sqrt(Math.max(1 - ((u - 0.33) / 0.33) ** 2 * (0.75 + 0.25 * ((u - 0.33) / 0.33) ** 2), 0)) : mix(0.108, 0.019, smooth(0.33, 0.92, u))
  const shape = (pts, far = 0.8) => curve(ring(pts.map(put), far)), stroke = pts => curve(thin(pts.map(put), 0.7), false)
  const us = [0, 0.004, 0.012, 0.025, 0.045, 0.07, 0.1, 0.14, 0.19, 0.25, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.87, 0.925]
  const edge = (k, by = 0) => [...us.map(u => [u, width(u) * k + by]), ...[...us].reverse().map(u => [u, -width(u) * k - by])]
  let fins = '', rays = ''
  const leaf = (mu, mv, ru, rv, tilt, root, n) => { for (const s of [-1, 1]) { const p = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 2 * PI, w = 1 + (Math.cos(a) > 0.2 ? 0.05 * Math.sin(i * 2.6) : 0), c = Math.cos(a) * ru * w, d = Math.sin(a) * rv; p.push([mu + c * Math.cos(tilt) - d * Math.sin(tilt), s * (mv + c * Math.sin(tilt) + d * Math.cos(tilt))]) } fins += shape(p)
    for (let i = 0; i < n; i++) { const a = mix(-0.95, 0.95, i / (n - 1)), c = Math.cos(a) * ru * 0.94, d = Math.sin(a) * rv * 0.94, e = [mu + c * Math.cos(tilt) - d * Math.sin(tilt), mv + c * Math.sin(tilt) + d * Math.cos(tilt)]; rays += stroke([[root[0], s * root[1]], [mix(root[0], e[0], 0.55), s * mix(root[1], e[1], 0.5)], [e[0], s * e[1]]]) } } }
  leaf(0.375, 0.165, 0.128, 0.052, 0.72, [0.285, 0.09], 10); leaf(0.63, 0.088, 0.064, 0.023, 0.5, [0.578, 0.056], 5)
  for (const s of [-1, 1]) {
    const lobe = t => 0.017 + 0.125 * t * (1.35 - 0.35 * t), end = v => 1.03 + 0.17 * smooth(0, 0.1, v) - 0.014 * noise(v * 90 + 9, 2 + s), p = [[0.84, 0]]
    for (let i = 0; i <= 8; i++) p.push([0.84 + 0.36 * i / 8 * 0.97, s * lobe(i / 8 * 0.97)])
    for (let i = 0; i <= 12; i++) { const v = lobe(0.97) * (1 - i / 12); p.push([end(v) - (i % 2) * 0.006, s * v]) }
    fins += shape(p, 0.6)
    for (let i = 0; i < 9; i++) { const k = (i + 0.4) / 9, v = lobe(0.97) * k; rays += stroke([[0.86, s * 0.014 * k], [0.97, s * lobe(0.36) * k * 0.96], [end(v) - 0.006, s * v]]) }
  }
  const patchAt = (u, v) => noise(u * 5.2 + 7.3, v * 7 + 3.1) * 0.75 + noise(u * 17, v * 19 + 5) * 0.25 + 0.16 * smooth(0.1, 0.02, Math.abs(u - 0.42)) - 0.3 * (u > 0.8 ? 1 : 0) - 0.3 * smooth(0.09, 0.03, u) - 0.435
  const patch = outlines((i, j) => { const u = i / 150 * 0.93, v = (j / 50 - 0.5) * 0.23; return Math.min(patchAt(u, v), (width(u) * 1.0 - Math.abs(v)) * 6) }, 150, 50, 0, (x, y) => put([x / 150 * 0.93, (y / 50 - 0.5) * 0.23])).filter(o => area(o.line) > 90).map(o => curve(ring(o.line, 0.8))).join('')
  // Scales overlap from the shoulder to the tail, each row half a scale over.
  let scale = ''
  for (let row = 7; row < 28; row++) for (let i = -4; i <= 4; i++) {
    const v = (i + (row % 2 ? 0.5 : 0)) / 27 * (0.55 + 0.45 * width((row + 1) / 31) / 0.108) * 1.02, u = row / 31, w = width(u)
    if (Math.abs(v) > w * 0.86) continue
    const h = 0.0172 * (0.55 + 0.45 * w / 0.108), a = put([u, v - h]).map(Math.round), b = put([u + 0.03, v]).map(Math.round), c = put([u, v + h]).map(Math.round), m = [2 * b[0] - (a[0] + c[0]) / 2, 2 * b[1] - (a[1] + c[1]) / 2].map(Math.round)
    const l = [m[0] - a[0], m[1] - a[1], c[0] - a[0], c[1] - a[1]]
    scale += `M${a[0]} ${a[1]}q${l.map((n, k) => (k && n >= 0 ? ' ' : '') + n).join('')}`
  }
  const back = []; for (let i = 0; i <= 8; i++) back.push([0.345 + 0.3 * i / 8, 0.0042 + 0.0125 * Math.sin(PI * (i / 8) ** 0.6)]); for (let i = 8; i >= 0; i--) back.push([0.345 + 0.3 * i / 8, -0.0042])
  let backRays = ''; for (let i = 1; i < 9; i++) backRays += stroke([[0.35 + 0.031 * i, -0.003], [0.362 + 0.031 * i, 0.006], [0.372 + 0.031 * i, 0.013 * Math.sin(PI * (i / 9.4) ** 0.6)]])
  const gill = [-1, 1].map(s => stroke(Array.from({ length: 7 }, (_, i) => { const a = 0.32 + 0.95 * i / 6; return [0.1 + Math.cos(a) * 0.105, s * Math.sin(a) * 0.105 / 0.9] }).filter(([u, v]) => Math.abs(v) < width(u)))).join('')
  const eyes = (r, du, dv) => [-1, 1].map(s => { const [x, y] = put([0.082 + du, s * (0.063 + dv)]); return `<circle cx="${num(x)}" cy="${num(y)}" r="${r}"/>` }).join('')
  const whisk = [-1, 1].map(s => stroke([[0.024, s * 0.036], [-0.008, s * 0.052], [-0.034, s * 0.078]]) + stroke([[0.012, s * 0.024], [-0.01, s * 0.03], [-0.026, s * 0.044]])).join('') + stroke([[0.012, -0.02], [0.006, 0], [0.012, 0.02]])
  const body = shape(edge(1), 0.5)
  defs += `<clipPath id="b${id}"><path d="${body}"/></clipPath>`
  return P('fin' + id, fins, ' opacity=".84"') + P('ray' + id, rays) + P('kink', body, ' stroke-width="9"') + P('body' + id, body) + P('patch' + id, patch)
    + `<g clip-path="url(#b${id})">${P('kscale', scale)}<path class="kshade" d="${body}"/><path class="kshine" d="${stroke([0.1, 0.2, 0.3, 0.42, 0.55, 0.7, 0.85].map(u => [u, width(u) * 0.12]))}"/></g>`
    + P('fin' + id, shape(back, 0.4)) + P('kline', backRays + gill + whisk + shape(back, 0.4)) + `<g class="kfill">${eyes(13, 0, 0)}</g><g fill="#fff">${eyes(4, -0.004, 0.004)}</g>`
}
fill('body0', [0.99, 0.975, 0.96], [0.9, 0.9, 0.93]); fill('body1', [0.24, 0.29, 0.47], [0.26, 0.32, 0.55]); fill('patch0', [0.86, 0.25, 0.13], [0.86, 0.25, 0.13]); fill('patch1', [0.88, 0.6, 0.2], [0.93, 0.68, 0.3])
fill('fin0', [0.97, 0.85, 0.81], [0.8, 0.74, 0.78]); fill('fin1', [0.42, 0.49, 0.66], [0.38, 0.45, 0.68]); line('ray0', [0.82, 0.5, 0.42], [0.47, 0.42, 0.52], 3); line('ray1', [0.2, 0.25, 0.42], [0.17, 0.21, 0.4], 3)
const KINK = [[0.17, 0.15, 0.28], [0.07, 0.07, 0.15]]
fill('kfill', ...KINK); rule('kink', 'stroke', ...KINK, ';stroke-linejoin:round'); line('kscale', ...KINK, 3.4, 'opacity:.42'); line('kline', ...KINK, 4.4, 'opacity:.8;stroke-linecap:round'); line('kshade', ...KINK, 74, 'opacity:.5;filter:url(#blur16)'); line('kshine', [1, 1, 1], [1, 1, 1], 34, 'opacity:.3;filter:url(#blur16);stroke-linecap:round')
line('ring', [0.54, 0.62, 0.79], [0.42, 0.48, 0.7], 8)
const pond = keep('koi', koi(0, 0.317) + koi(1, 0.317 + PI))

// ---- Mist, lights, a boat ----
// Mist drawn the old way: long bars with round ends, three to a bank, joined with soft corners. Ten units to a point.
const bankAt = (x, y) => { const bar = (cx, half, cy, r) => Math.hypot(Math.max(Math.abs(x - cx) - half, 0), y - cy) - r; return joined(joined(bar(0, 74, 0, 9), bar(46, 92, -14, 6.5), 7), bar(-30, 56, -25, 5), 7) }
const cloud = curve(ring(outlines((i, j) => -bankAt(i / 260 * 260 - 110, 16 - j / 60 * 52), 260, 60, 0, (x, y) => [(x - 110) * 10, -(16 - y / 60 * 52) * 10]).sort((a, b) => area(b.line) - area(a.line))[0].line, 1.2))
const leafs = seed => { let a = ''; for (let i = 0; i < 26; i++) { const x = (hash(i, seed) * 270 - 115) * 10, y = (hash(i, seed + 2) * 74 - 26) * 10, r = 5 + 21 * hash(i, seed + 4) ** 2.2, t = hash(i, seed + 6) * PI, c = Math.cos(t) * r, s = Math.sin(t) * r; a += straight([[x + c, y + s], [x - s * 0.7, y + c * 0.7], [x - c, y - s], [x + s * 0.7, y - c * 0.7]]) } return a }
keep('mist', cloud + leafs(1))
const FOG = [[0.965, 0.95, 0.955], [0.26, 0.31, 0.51]]
defs += downAt('fog', -90, 300, [[0, ...FOG, 0.95], [0.3, ...FOG, 0.8], [1, ...FOG, 0.12]]) + downAt('gilt', -90, 230, [[0, [0.86, 0.68, 0.46], [0.72, 0.6, 0.45], 0.95], [0.5, [0.86, 0.68, 0.46], [0.72, 0.6, 0.45], 0.4], [1, [0.86, 0.68, 0.46], [0.72, 0.6, 0.45], 0]])
fill('leafs', [0.89, 0.68, 0.33], [0.84, 0.66, 0.36], 'opacity:.8')
const mist = seed => `<path fill="url(#fog)" stroke="url(#gilt)" stroke-width="7" d="${cloud}"/>` + P('leafs', leafs(seed))
// A paper lantern on its raft, a hundred units high, its flame inside and its light broken on the water.
const lamp = (() => {
  const R = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`
  let bars = ''; for (let i = 0; i < 11; i++) { const t = i / 11, w = 30 * (1 - t * 0.55) * (0.6 + 0.6 * hash(i, 71)), y = 12 + 15 * i; bars += `M${Math.round((-w + 9 * (hash(i, 72) - 0.5)) * 10)} ${y * 10}q${Math.round(w * 10)} ${Math.round(40 * (hash(i, 73) + 0.4))} ${Math.round(w * 20)} 0t${Math.round(-w * 20)} 0z` }
  const sway = t => 150 * Math.sin(t * 8.6 + 0.7) * Math.sqrt(t), half = (t, i) => (215 * (1 - t) ** 0.9 + 22) * (0.72 + 0.5 * hash(i, 75)), a = [], b = []
  for (let i = 0; i <= 15; i++) { const t = i / 15, y = 40 + 3500 * t; a.push([sway(t) - half(t, i), y]); b.unshift([sway(t) + half(t, i + 40), y]) }
  const trail = curve([...a, ...b])
  const sheet = 'M-310 -60L-345 -820H345L310 -60z'
  return `<g id="lamp"><circle r="3600" cy="-400" fill="url(#glow)"/><path fill="url(#trail)" d="${trail}"/><path fill="url(#streak)" d="${bars}"/><path fill="url(#sheet)" d="${sheet}"/><path class="wood" opacity=".5" d="${R(-112, -820, 14, 760)}${R(98, -820, 14, 760)}${R(-335, -575, 670, 12)}${R(-322, -325, 644, 12)}"/><g fill="none" class="crest2"><circle cy="-500" r="118" stroke-width="22"/></g><path class="wood" opacity=".72" d="M0-556c34 22 34 56 0 72c-34-16-34-50 0-72zM-10-478c-36-4-62 14-58 44c30 6 54-10 58-44zM10-478c36-4 62 14 58 44c-30 6-54-10-58-44z"/><path class="wood" d="${R(-372, -858, 744, 58)}M-345 -820h40l-14 760h-30zM345 -820h-40l14 760h30z${R(-345, -84, 690, 48)}${R(-470, -36, 940, 82)}"/><path fill="#ffd9a0" opacity=".35" d="${R(-372, -858, 744, 12)}${R(-470, -36, 940, 12)}"/></g>`
})()
fill('wood', [0.42, 0.15, 0.12], [0.2, 0.065, 0.05]); rule('crest2', 'stroke', [0.42, 0.15, 0.12], [0.2, 0.065, 0.05], ';opacity:.55')
defs += round('glow', [0.06, 0.14, 0.24, 0.36, 0.52, 0.72, 1].map(t => [t, [1, 0.66, 0.4], [1, 0.57, 0.26], Math.exp(-t * 3.6 * 1.15) * (1 - smooth(0.7, 1, t)) * 0.8])) + round('sheet', [[0, [1, 0.95, 0.8], [1, 0.95, 0.74]], [0.35, [1, 0.87, 0.66], [1, 0.8, 0.5]], [1, [0.95, 0.66, 0.44], [0.89, 0.37, 0.14]]], ' cy=".68" r=".62"')
  + downAt('trail', 0, 3500, [[0, [1, 0.64, 0.38], [1, 0.6, 0.3], 0.62], [0.35, [1, 0.66, 0.42], [1, 0.56, 0.28], 0.34], [1, [1, 0.7, 0.45], [1, 0.55, 0.28], 0]]) + downAt('streak', 0, 1750, [[0, [1, 0.62, 0.36], [1, 0.62, 0.31], 0.9], [1, [1, 0.7, 0.45], [1, 0.55, 0.28], 0]])
keep('lamp', lamp)
// A trading boat with one square sail. Ten units to a point.
const boat = (() => {
  let seams = ''; for (let i = 1; i < 5; i++) seams += `M${-70 + 32 * i} -232q22 100 ${-4} 206`
  for (let i = 1; i < 4; i++) seams += `M-66 ${-232 + 52 * i}q80 14 158 0`
  return P('hull', 'M-160 -34C-120 -14 100 -14 150 -52L128 14C60 28 -90 28 -132 12zM8 -262h9V-20h-9zM-150 -40h26v10h-26z') + P('sail', 'M-74 -240H88C112 -170 108 -90 84 -26C40 -14 -30 -14 -66 -26C-46 -90 -50 -170 -74 -240z') + `<path class="seam" d="${seams}"/>` + P('hull', 'M-86 -248H100v9H-86z')
    + `<path class="hull" opacity=".28" d="M-130 26q130 18 260 0l-30 16q-100 12 -200 0z"/><path class="sail" opacity=".3" d="M-60 52q70 12 140 0l-14 16q-60 8 -112 0zM-44 80q54 8 100 0l-12 12q-40 6 -76 0z"/><circle cx="-112" cy="-62" r="62" fill="url(#ember)"/>`
})()
fill('hull', [0.23, 0.26, 0.4], [0.03, 0.035, 0.085]); fill('sail', [0.985, 0.97, 0.96], [0.5, 0.52, 0.66]); line('seam', [0.7, 0.71, 0.8], [0.3, 0.32, 0.46], 4.5)
defs += round('ember', [[0, [1, 0.8, 0.6], [1, 0.82, 0.5], 1], [0.25, [1, 0.8, 0.6], [1, 0.62, 0.3], 0.7], [1, [1, 0.8, 0.6], [1, 0.62, 0.3], 0]])

// ---- What the season lets fall ----
const flake = [
  // Six arms, each with two pairs of barbs.
  `<g stroke="#fff" stroke-width="8" stroke-linecap="round" fill="none">${[0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a})" d="M0 0V-100M0-42l-22-22M0-42l22-22M0-68l-15-15M0-68l15-15M-9-16h18"/>`).join('')}</g>`,
  '<path class="petal" d="M0 92C-62 58-78-24-38-88L0-62L38-88C78-24 62 58 0 92z"/><path stroke="#d98aa4" stroke-width="5" opacity=".5" fill="none" d="M0 84V-40M-8 40Q-34 0-30-52M8 40Q34 0 30-52"/>',
  '<circle r="230" fill="url(#ember)" opacity=".9"/><circle r="24" fill="#fbf6a8"/>',
  (() => { let d = 'M0 118'; const tip = [], n = 7; for (let i = 0; i < n; i++) { const a = -PI / 2 + (i - 3) * 0.72, l = [0.5, 0.78, 0.96, 1.08, 0.96, 0.78, 0.5][i] * 100, w = 0.2, inner = 34; const p = (r, b) => `${Math.round(Math.cos(b) * r)} ${Math.round(Math.sin(b) * r)}`; d += `${i ? 'L' : 'M'}${p(inner, a - 0.36)}Q${p(l * 0.62, a - w)} ${p(l, a)}Q${p(l * 0.62, a + w)} ${p(inner, a + 0.36)}` } return `<path class="maple" d="${d.replace('M0 118', '')}L4 34L3 112H-3L-4 34z"/><path stroke="#5a1512" stroke-width="4" opacity=".45" fill="none" d="${[-2, -1, 0, 1, 2].map(i => { const a = -PI / 2 + i * 0.72; return `M0 24L${Math.round(Math.cos(a) * 74)} ${Math.round(Math.sin(a) * 74)}` }).join('')}"/>` })(),
]
fill('petal', [0.97, 0.78, 0.84], [0.9, 0.7, 0.78]); fill('maple', [0.82, 0.32, 0.15], [0.76, 0.27, 0.13])
const fallen = season => {
  let far = '', o = ''
  // Places keep to the two margins, and off the disc's face and the koi.
  for (let i = 0; i < 64; i++) {
    const r = hash(i, 5.1), isLeft = hash(i, 9.1) < 0.62, u = Math.round(isLeft ? -8250 + 2650 * hash(i, 1.3) : -2560 + 2500 * hash(i, 1.3)), y = Math.round(-3150 + 3560 * hash(i, 2.7))
    if (season === 0 && i > 27) { far += `M${u} ${y}h0`; continue }
    if (i > [27, 24, 26, 22][season]) break
    o += `<use href="#flake" transform="translate(${u} ${y})rotate(${Math.round(hash(i, 6.6) * 360)})scale(${num([0.09 + 0.12 * r ** 1.6, 0.1 + 0.1 * r, 0.16 + 0.06 * r, 0.13 + 0.13 * r][season], 2)})"/>`
  }
  return world(`<g opacity=".85">${o}</g>${P('motes', far, ' opacity=".6"')}`)
}

// ---- The sheet of paper ----
defs += `<filter id="soft" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="42"/></filter><filter id="blur16" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter><filter id="blur30" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="22"/></filter>`
  + `<clipPath id="disc"><circle r="1000"/></clipPath>`
let fibres = ''
for (let i = 0; i < 54; i++) { const x = 20 + 390 * hash(i, 81), y = 16 + 338 * hash(i, 82), a = hash(i, 83) * PI, l = 5 + 13 * hash(i, 84), b = 9 * (hash(i, 85) - 0.5), c = Math.cos(a) * l, d = Math.sin(a) * l; fibres += `M${Math.round(x)} ${Math.round(y)}q${Math.round(c / 2 - d / l * b)} ${Math.round(d / 2 + c / l * b)} ${Math.round(c)} ${Math.round(d)}` }
line('fibre', [1, 1, 1], [0.3, 0.36, 0.6], 0.6)
// The tooth of the paper: a fine grain, white by night and ink by day, two or three steps of 255 deep. It is what keeps the
// soft skies from showing bands.
const tooth = (id, [red, green, blue], deep, floor) => `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".5 .28" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 ${red} 0 0 0 0 ${green} 0 0 0 0 ${blue} ${deep} 0 0 0 ${floor}"/></filter>`
defs += tooth('toothN', [0.8, 0.85, 1], 0.058, -0.022) + tooth('toothD', [0.2, 0.2, 0.36], 0.082, -0.031)
const PAGE = [[0.874, 0.886, 0.922], [0.063, 0.082, 0.165]]
defs += across('calm', [0, 0.1, 0.2, 0.3, 0.7, 0.8, 0.9, 1].map(t => [t, ...PAGE, 0.4 * smooth(0, 0.3, 0.5 - Math.abs(t - 0.5))]))

// Every part is drawn a thousand units high and put in its place by a scale and a move in CSS, which follow the window
// when it is resized. A nested picture's own size does not: Chrome reads it once.
const SIZE = {
  w: 'max(100vw/9200px,38.1966vh/2000px)', c: 'var(--r)/1000px', l: '19.1vh/1000px', k: 'min(max(var(--m)*.472,70px),170px,14.6vh)/1000px', b1: 'max(7vh,75px)/1000px', b2: 'var(--r)*.44/1000px',
  o: 'max(7.4vh,92px)/1000px', p0: 'max(1.5vh,17px)/1000px', p1: 'max(1.2vh,14px)/1000px', p2: 'max(1.75vh,18px)/1000px', p3: 'max(.75vh,9px)/1000px', p4: 'max(.65vh,8px)/1000px',
}
const PLACE = {
  w: ['100vw', '61.8034vh'], c: ['100vw', '61.8034vh'], l: ['var(--s) + var(--m)*.382', '61.8034vh'], k: ['var(--s) + var(--m)*.618 - 6px', '29.2vh'], b1: ['var(--s) + var(--m)*.236', '12.5vh'], b2: ['100vw - var(--r)*.3', 'calc(61.8034vh - var(--r)*1.236)'],
  o: ['var(--s) + var(--m)*.69', '61.7vh'], p0: ['4.55vw', '78.4vh'], p1: ['var(--s) + var(--m)*.34', '75.4vh'], p2: ['100vw - var(--r)*1.3', '82.4vh'], p3: ['var(--s) + var(--m)*.86', '69.3vh'], p4: ['100vw - var(--r)*2.25', '67.6vh'],
}
const layout = `:root{--s:0px;--m:max(16px,(100vw - var(--s) - 752px)/2);--r:min(max((var(--m) - 14px)*.618,92px),19.1vh)}@media(min-width:900px){:root{--s:270px}}`
  + Object.entries(PLACE).map(([c, [x, y]]) => `.${c}{transform:translate(calc(${x}),${y}) scale(calc(${SIZE[c]}))}`).join('')
  + `.hush{transform:translate(calc(var(--s) + var(--m) - 210px),61.8034vh) scale(11.72,calc(38.3vh/100px))}.words{x:calc(var(--s) + var(--m) - 210px);width:min(1172px,100vw + 200px);height:100%}@media(max-width:1250px){.k,.b1{display:none}}@media(prefers-color-scheme:dark){.day{display:none}}@media(prefers-color-scheme:light){.night{display:none}}`
const box = (c, inner) => `<g class="${c}">${inner}</g>`
const world = inner => box('w', inner), cluster = inner => box('c', inner), left = inner => box('l', inner)
const small = (c, id) => `<use class="${c}" href="#${id}"/>`
line('motes', [1, 1, 1], [0.8, 0.84, 0.95], 9, 'stroke-linecap:round')

// Behind the words the water keeps its colour and loses most of its lines, with no edge to see.
const hush = `<g class="hush"><rect width="100" height="100" fill="url(#sea)" mask="url(#hushed)"/></g>`
defs += across('hushAt', [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.6, 0.68, 0.76, 0.84, 0.92, 1].map(t => [t, [1, 1, 1], [1, 1, 1], 0.62 * smooth(0, 0.4, 0.5 - Math.abs(t - 0.5))]))
// Three pictures lie one on the other: the land and what the water holds, the water's face, then all that stands before it.
const back = `<rect width="100%" height="61.9%" fill="url(#sky)"/>`
  + world(`<g class="night" stroke="#d9dcf0" stroke-linecap="round" fill="none">${keep('stars', starry())}</g>`)
  + cluster(`<g transform="translate(-618 -2000)"><circle r="2400" fill="url(#halo)" opacity="@glow@"/><use class="night" href="#hareMoon"/><use class="day" href="#crowSun"/><circle class="disc2" r="1090"/></g>`)
  + left(mountain)
  + world(`<path fill="url(#far)" d="${far}"/><path fill="url(#near)" d="${near}"/>`)
  + left(`<path fill="url(#wood)" opacity=".5" d="${backL}"/>`)
  + `<rect y="54.5%" width="100%" height="7.4%" fill="url(#haze)"/>`
  + left(`<circle class="night" cx="${PAGODA}" cy="${Math.round(pagoda.foot - 80)}" r="210" fill="url(#ember)" opacity=".3"/><path fill="url(#wood)" d="${pagoda.d}"/>${P('window', pagoda.lights, ' opacity=".8"')}<path fill="url(#wood)" d="${shoreL}"/>`)
  + cluster(`<path fill="url(#wood)" d="${shoreR}"/>${P('geese', geese, ' opacity=".8"')}`)
  + `<rect y="61.8034%" width="100%" height="38.3%" fill="url(#sea)"/>`
  + world(`<g fill="url(#crests)" fill-rule="evenodd">${water.crests.map(d => `<path opacity=".13" d="${d}"/>`).join('')}</g>`)
  + left(`<path fill="url(#other)" d="${other}"/>${P('otherCap', otherCap, ' opacity=".72"')}${P('lap', laps, ' opacity=".42"')}`)
  + cluster(`<g mask="url(#pool2)"><path fill="url(#pool)" d="M-1800 0h1900v1500h-1900z"/><circle cx="${GX}" cy="588" r="480" fill="url(#otherGlow)"/><g transform="translate(${GX} 588) scale(.192 -.192)"><use class="day" href="#hareMoon"/><use class="night" href="#crowSun"/></g></g>`)
const surface = world(`<g stroke="url(#flow)"><g id="lines" fill="none"><path stroke-width="3.7" d="${water.bold}"/><path stroke-width="2.7" d="${water.fine}"/><path stroke-width="2.2" opacity=".85" d="${water.far}"/></g></g><g mask="url(#pool2)"><use href="#lines" class="warm2" opacity=".55"/></g><g class="ripple"><path id="rip" opacity=".55" d="${water.ripple}"/><use href="#rip" x="-3170" y="5"/><use href="#rip" x="6030" y="5"/></g>${P('fleck', water.flecks, ' opacity=".5"')}${P('spark', water.sparks, ' opacity=".34"')}`) + hush
const front = box('k', `<g class="ring"><circle r="1000" opacity=".62"/><circle r="1618" opacity=".36"/><circle r="2618" opacity=".1"/></g>${pond}`)
  + cluster(`${riverArt}<circle cx="${door}" cy="-1975" r="300" fill="url(#door)"/>`)
  + box('b1', mist(1)) + box('b2', `<g transform="scale(-1 1)">${mist(31)}</g>`)
  + cluster(fanArt + wetArt + P('collar', collars, ' opacity=".7"') + keep('gates', gates()) + `<use href="#gate" transform="translate(${GX} 370) scale(.618)"/>`)
  + small('o', 'boat') + ['p3', 'p4', 'p1', 'p0', 'p2'].map(c => small(c, 'lamp')).join('')
  + `<rect class="words" fill="url(#calm)"/>@fallen@`
  + `<rect width="100%" height="100%" fill="url(#paper)" opacity=".13"/>` + ['N', 'D'].map(k => `<rect class="${k === 'N' ? 'night' : 'day'}" width="100%" height="100%" filter="url(#tooth${k})"/>`).join('')
rule('disc2', 'stroke', [0.88, 0.47, 0.36], [0.75, 0.73, 0.68], ';stroke-width:4.5;fill:none;opacity:.55'); rule('warm2', 'stroke', ...WARM)
const art = keep('gate', gate())
const defsAll = `${defs}<g id="gate">${art}@snow@</g><path id="shape" d="${gateShape()}"/>${moonArt}${sunArt}${lamp}<g id="boat">${keep('boat', boat)}</g><g id="flake">@flake@</g><pattern id="paper" patternUnits="userSpaceOnUse" width="430" height="370"><path class="fibre" d="${fibres}"/></pattern>`
  + `<mask id="pool2" maskUnits="userSpaceOnUse" x="-1700" y="0" width="1800" height="1420"><ellipse cx="${GX}" cy="660" rx="850" ry="720" fill="url(#poolMask)"/></mask><mask id="hushed" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><rect width="100" height="100" fill="url(#hushAt)"/></mask>`
const tight = markup => markup.replace(/ d="([^"]+)"/g, (_, d) => ` d="${tighten(d)}"`)
// Each picture carries only the shapes, colours and places it uses.
const pieces = (() => { const out = new Map(), tag = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g; let depth = 0, from = 0, id = ''
  for (let m; (m = tag.exec(defsAll));) { if (!m[1] && depth === 0) { from = m.index; id = m[3].match(/ id="([^"]+)"/)[1] } if (m[1]) depth--; else if (!m[4]) depth++; if (depth === 0) out.set(id, defsAll.slice(from, tag.lastIndex)) }
  return out })()
const picture = (body, more, sheet = layout) => {
  const used = new Set(), look = t => { for (const [, a, b] of t.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) { const id = a || b; if (!used.has(id) && pieces.has(id)) { used.add(id); look(pieces.get(id)) } } }
  look(body); look(more)
  let all = body + more + [...used].map(id => pieces.get(id)).join('')
  for (const [name, rule] of tones) if (new RegExp(`class="(?:[^"]* )?${name}[ "]`).test(all) && /url\(#/.test(rule)) { look(rule); all = body + more + [...used].map(id => pieces.get(id)).join('') }
  const has = name => new RegExp(`class="(?:[^"]* )?${name}[ "]`).test(all)
  const sheets = sheet.match(/@media[^{]+\{(?:[^{}]+\{[^}]*\})+\}|[^{}@]+\{[^}]*\}/g)
  const css = sheets.filter(t => t.startsWith(':root') || t.startsWith('@media') || has(t.slice(1, t.indexOf('{')))).join('') + [...tones].filter(([n]) => has(n)).map(([, t]) => t).join('')
  return tight(`<svg xmlns="http://www.w3.org/2000/svg"><style>${css}</style><defs>${[...pieces].filter(([id]) => used.has(id)).map(([, t]) => t).join('')}</defs>${body}</svg>`)
}
// A phone takes one picture, so it gets the same scene with fewer lines on the water, laid out for a 1512 by 945 window
// and cropped to its right side. Its places are plain numbers, which every browser reads.
const PHONE = [1512, 945]
const phoneSheet = (() => {
  const [W, H] = PHONE, s = 270, m = (W - s - 752) / 2, r = Math.min(Math.max((m - 14) * 0.618, 92), 0.191 * H)
  const value = t => num(Function('s', 'm', 'r', 'min', 'max', `return ${t.replace(/([\d.]+)vw/g, `($1*${W / 100})`).replace(/([\d.]+)vh/g, `($1*${H / 100})`).replace(/(\d)px/g, '$1').replace(/var\(--(\w)\)/g, '$1').replace(/calc/g, '').replace(/(^|[(*/+\- ,])\.(\d)/g, '$10.$2')}`)(s, m, r, Math.min, Math.max), 5)
  return ':root{}' + Object.entries(PLACE).map(([c, [x, y]]) => `.${c}{transform:translate(${value(x)}px,${value(y)}px) scale(${value(SIZE[c])})}`).join('')
    + `.hush{transform:translate(${s + m - 210}px,${value('61.8034vh')}px) scale(11.72,${value('38.3vh/100')})}.words{x:${s + m - 210}px;width:1172px;height:100%}@media(prefers-color-scheme:dark){.day{display:none}}@media(prefers-color-scheme:light){.night{display:none}}`
})()
const phone = back.replace(/<g fill="url\(#crests\)".*?<\/g>/s, '').replace(backL, '') + world(`<g fill="none" stroke="url(#flow)" stroke-width="3.7"><path d="${water.bold}"/></g><g class="ripple" opacity=".55"><path id="rip" d="${water.ripple.slice(0, water.ripple.indexOf('M', water.ripple.length * 0.36))}"/><use href="#rip" x="-3170" y="5"/><use href="#rip" x="6030" y="5"/></g>`) + hush + front

const SNOW = tight(snow()), FLAKES = flake.map(tight), FALLEN = [0, 1, 2, 3].map(fallen).map(tight), later = SNOW + FLAKES.join('') + FALLEN.join('')
const out = {
  LAND: picture(back, shadowAt(0.45)), WATER: picture(surface, ''), FRONT: picture(front, later),
  PHONE: picture(phone, shadowAt(0.45) + later, phoneSheet).replace('<svg ', `<svg viewBox="0 0 ${PHONE.join(' ')}" preserveAspectRatio="xMaxYMid slice" `),
  SNOW, FLAKES, FALLEN,
}
writeFileSync(new URL('../hooks/pictures.ts', import.meta.url), '// Written by tools/scene.mjs. The marks between @ signs are filled in by scene.ts.\n' + Object.entries(out).map(([k, v]) => `export const ${k}${Array.isArray(v) ? ': readonly string[]' : ': string'} = ${JSON.stringify(v)}\n`).join(''))
console.log(['LAND', 'WATER', 'FRONT', 'PHONE'].map(k => `${k} ${out[k].length}`).join(', '), '|', Object.entries(report).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '))
