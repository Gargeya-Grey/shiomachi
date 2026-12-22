// The water's face: crests, lines of current, flecks of light, and the fine ripple near the horizon.
import { mix, clamp, smooth, hash, weave, outlines, span, area, thin, ring, curve, straight, nearby } from './pen.mjs'
const PT = 0.277905, GX = -809, PI = Math.PI
export const zAt = v => 1 / (v / 2000 + 0.11)
export const swellAt = (u, v) => { const z = zAt(v); return weave((u - GX) * PT * z * 0.00062 + 0.096, z * 0.4 + 0.51).x }
export const chopAt = (u, v) => { const z = zAt(v); return weave((u - GX) * PT * z * 0.0013 + 0.174, z * 0.68 - 0.39) }
export const flowAt = (u, v) => swellAt(u, v) * 9 + chopAt(u, v).x * 3
export const drawWater = () => {
  const NX = 1300, NY = 560, U0 = -9230, U1 = 30
  const toV = y => 2040 * (y / NY) ** 1.6 + 6, toU = x => mix(U0, U1, x / NX)
  const place = (x, y) => [toU(x), toV(y)]
  const swell = new Float64Array((NX + 1) * (NY + 1)), flow = new Float64Array(swell.length)
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const u = toU(i), v = toV(j), k = j * (NX + 1) + i; swell[k] = swellAt(u, v); flow[k] = swell[k] * 9 + chopAt(u, v).x * 3 }
  const lay = (f, level, shut) => outlines((i, j) => f[j * (NX + 1) + i], NX, NY, level, place, shut)
  // How fast the field climbs, for each point of the page: where lines would crowd, some of them stop.
  const steep = ([u, v]) => { const e = 4, f = flowAt(u, v); return Math.hypot(flowAt(u + e, v) - f, flowAt(u, v + e) - f) / (e * PT) }
  const lines = { bold: [], fine: [], far: [] }
  for (let level = 1; level <= 11; level++) for (const o of lay(flow, level, false)) {
    const most = level % 4 === 0 ? 0.6 : level % 2 === 0 ? 0.4 : 0.27
    let part = []
    const done = isShut => {
      const isFar = part.length > 2 && part[part.length >> 1][1] < 520
      if (part.length > 2 && span(part) > (isFar ? 70 : 150)) {
        const v = part[part.length >> 1][1], far = isFar ? 1.3 : mix(1.5, 3, smooth(200, 1500, v))
        // Behind the words the water is hushed: there the finer lines may rest.
        const u = part[part.length >> 1][0]
        if (!(level % 2 && u > -5100 && u < -2900 && span(part) < 420)) lines[isFar ? 'far' : level % 2 ? 'fine' : 'bold'].push(curve(isShut ? ring(part, far) : thin(part, far), isShut))
      }
      part = []
    }
    const crowded = o.line.map((p, i) => i % 4 === 0 && steep(p) > most * (p[1] < 520 ? 1.7 : 1) * (1 + 0.3 * hash(i, level)))
    for (let i = 0; i < o.line.length; i++) { if (crowded[i - i % 4]) { if (part.length) done(false) } else part.push(o.line[i]) }
    if (part.length) done(o.isLoop && part.length === o.line.length)
  }
  const crests = [0.565, 0.595, 0.625, 0.66].map(level => lay(swell, level, true).filter(o => o.isLoop && area(o.line) > 3000 && o.line.some(p => p[1] > 45)).map(o => curve(ring(o.line, 4.4))).join(''))
  // Flecks: the peaks of the finest noise, each cut out where it stands on the water and then seen from here.
  const flecks = [], W = 0.0013 * 128, D = 0.68 * 128
  for (let gz = Math.floor((zAt(2010) - 0.39 / 0.68) * D); gz < (zAt(150) - 0.39 / 0.68) * D; gz++) {
    const z = gz / D + 0.39 / 0.68, v = (1 / z - 0.11) * 2000
    if (v < 100 || v > 2020) continue
    for (let gx = Math.floor((-9200 - GX) * PT * z * W + 0.174 * 128); gx < (0 - GX) * PT * z * W + 0.174 * 128; gx++) {
      const at = (a, b) => { const zz = (gz + b) / D + 0.39 / 0.68, X = (gx + a - 0.174 * 128) / W; return [GX + X / (PT * zz), (1 / zz - 0.11) * 2000] }
      const f = (a, b) => { const c = weave((gx + a) / 128, (gz + b) / 128); return Math.min(c.w - 0.83, (c.z - 0.55) * 1.5) }
      if (f(0, 0) < 0.03) continue
      const pts = []
      for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI; let r = 0; while (r < 1.1 && f(Math.cos(a) * r, Math.sin(a) * r) > 0) r += 0.08; pts.push(at(Math.cos(a) * r, Math.sin(a) * r)) }
      flecks.push({ pts, size: area(pts), v, u: pts[0][0] })
    }
  }
  const isQuiet = u => u > -5300 && u < -2700, rank = f => f.size / f.v ** 1.25 * (0.5 + hash(f.v, 3)) * (isQuiet(f.u) ? 0.12 : 1)
  const near = flecks.filter(f => f.v >= 470).sort((a, b) => rank(b) - rank(a))
  const chosen = near.slice(0, 900).map(f => straight(thin([...f.pts, f.pts[0]], 1.3).slice(0, -1))).filter(d => (d.match(/-?\d+/g) || []).length >= 6)
  // Far away a fleck is only a spark: one short stroke.
  const sparks = flecks.filter(f => f.v < 470 && f.size > 6).sort((a, b) => hash(a.u, a.v) - hash(b.u, b.v)).slice(0, 740).map(f => { const xs = f.pts.map(p => p[0]), x = Math.min(...xs); return `M${Math.round(x)} ${Math.round(f.v)}h${Math.max(2, Math.round(Math.max(...xs) - x))}` })
  // Ripple: short strokes that lie along the lines of current, thick towards the horizon.
  const ripple = []
  for (let i = 0; i < 940; i++) {
    const v = 9 + 470 * hash(i, 41) ** 1.9, u = -9200 + 9200 * hash(i, 42), l = (9 + 0.16 * v) * (0.7 + 2.4 * hash(i, 43) ** 2)
    const e = 3, fu = flowAt(u + e, v) - flowAt(u - e, v), fv = flowAt(u, v + e / 2) - flowAt(u, v - e / 2), slope = clamp(-(fu / (2 * e)) / ((fv / e) || 1), -0.16, 0.16) * smooth(20, 200, v)
    ripple.push(`M${Math.round(u)} ${Math.round(v)}l${Math.round(l)} ${Math.round(l * slope)}`)
  }
  return { bold: lines.bold.join(''), fine: lines.fine.join(''), far: lines.far.join(''), sparks: nearby(sparks), crests, flecks: nearby(chosen), ripple: nearby(ripple) }
}
