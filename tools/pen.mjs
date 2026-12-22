// Drawing tools: the noise the scene is woven from, outlines of any field, and paths in few characters.
export const G = 0.618034
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (x, a, b) => Math.min(Math.max(x, a), b)
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const mod = (a, b) => a - b * Math.floor(a / b)
export const fract = x => x - Math.floor(x)
export const hash = (x, y) => fract(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453)
const tiled = (x, y, per, seed) => {
  const cx = Math.floor(x), cy = Math.floor(y), fx = x - cx, fy = y - cy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const x0 = mod(cx, per) + seed, x1 = mod(cx + 1, per) + seed, y0 = mod(cy, per), y1 = mod(cy + 1, per)
  return mix(mix(hash(x0, y0), hash(x1, y0), ux), mix(hash(x0, y1), hash(x1, y1), ux), uy)
}
export const noise = (x, y) => tiled(x, y, 4096, 0)
const layered = (x, y, seed) => tiled(x, y, 8, seed) * 0.62 + tiled(x * 2, y * 2, 16, seed + 20) * 0.27 + tiled(x * 4, y * 4, 32, seed + 40) * 0.11
// Four noises that tile, soft to fine, at (u, v) in turns of the tile.
export const weave = (u, v) => {
  const x = mod(u, 1) * 8, y = mod(v, 1) * 8
  return { get x() { return layered(x, y, 1) }, get y() { return layered(x, y, 61) }, get z() { return tiled(x * 4, y * 4, 32, 121) }, get w() { return tiled(x * 16, y * 16, 128, 141) } }
}

// ---- Shapes as distances ----
export const oval = (x, y, mx, my, rx, ry, tilt) => {
  const dx = x - mx, dy = y - my, c = Math.cos(tilt), s = Math.sin(tilt)
  return (Math.hypot((dx * c + dy * s) / rx, (dy * c - dx * s) / ry) - 1) * Math.min(rx, ry)
}
export const joined = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1); return mix(b, a, h) - k * h * (1 - h) }

// ---- Outlines ----
// Every line where f passes `level`, on a grid of nx by ny cells; `place` turns grid places into the picture's own.
// With `shut`, the ground outside the grid counts as below the level, so each outline closes.
export const outlines = (f, nx, ny, level, place, shut = true) => {
  const pad = shut ? 1 : 0, cols = nx + 1 + 2 * pad, rows = ny + 1 + 2 * pad
  const v = new Float64Array(cols * rows)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const out = pad && (i === 0 || j === 0 || i === cols - 1 || j === rows - 1)
    v[j * cols + i] = out ? -1e-4 : f(i - pad, j - pad) - level
  }
  const next = new Map(), key = (i, j, side) => (j * cols + i) * 2 + side
  const spot = new Map()
  const cut = (i, j, side) => {
    const k = key(i, j, side)
    if (!spot.has(k)) {
      const a = v[j * cols + i], b = side ? v[(j + 1) * cols + i] : v[j * cols + i + 1], t = a / (a - b)
      const x = clamp(i - pad + (side ? 0 : t), 0, nx), y = clamp(j - pad + (side ? t : 0), 0, ny)
      spot.set(k, place(x, y))
    }
    return k
  }
  const link = (a, b) => { if (!next.has(a)) next.set(a, []); if (!next.has(b)) next.set(b, []); next.get(a).push(b); next.get(b).push(a) }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = v[j * cols + i] > 0, b = v[j * cols + i + 1] > 0, c = v[(j + 1) * cols + i + 1] > 0, d = v[(j + 1) * cols + i] > 0
    const e = []
    if (a !== b) e.push(cut(i, j, 0)); if (b !== c) e.push(cut(i + 1, j, 1)); if (c !== d) e.push(cut(i, j + 1, 0)); if (d !== a) e.push(cut(i, j, 1))
    if (e.length === 2) link(e[0], e[1])
    if (e.length === 4) { if (a) { link(e[0], e[1]); link(e[2], e[3]) } else { link(e[0], e[3]); link(e[1], e[2]) } }
  }
  const seen = new Set(), out = []
  const walk = (from, isLoop) => {
    const line = [spot.get(from)]; seen.add(from)
    for (let at = from; ;) {
      const to = next.get(at).find(k => !seen.has(k))
      if (to === undefined) break
      seen.add(to); line.push(spot.get(to)); at = to
    }
    if (line.length > 2) out.push({ line, isLoop })
  }
  for (const [k, n] of next) if (n.length === 1 && !seen.has(k)) walk(k, false)
  for (const k of next.keys()) if (!seen.has(k)) walk(k, true)
  return out
}
export const span = line => { let l = 0; for (let i = 1; i < line.length; i++) l += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); return l }
export const area = line => { let a = 0; for (let i = 0; i < line.length; i++) { const p = line[i], q = line[(i + 1) % line.length]; a += p[0] * q[1] - q[0] * p[1] } return Math.abs(a / 2) }
// Drops the points a line can do without, to within `far`.
export const thin = (line, far) => {
  const keep = new Uint8Array(line.length); keep[0] = keep[line.length - 1] = 1
  const todo = [[0, line.length - 1]]
  while (todo.length) {
    const [a, b] = todo.pop(); let worst = far, at = -1
    const [ax, ay] = line[a], dx = line[b][0] - ax, dy = line[b][1] - ay, l = Math.hypot(dx, dy)
    for (let i = a + 1; i < b; i++) {
      const px = line[i][0] - ax, py = line[i][1] - ay
      const d = l < 1e-9 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / l
      if (d > worst) { worst = d; at = i }
    }
    if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]) }
  }
  return line.filter((_, i) => keep[i])
}
export const ring = (line, far) => { const h = line.length >> 1; return [...thin(line.slice(0, h + 1), far), ...thin([...line.slice(h), line[0]], far).slice(1, -1)] }

// ---- Paths in few characters ----
const pack = list => { let s = ''; for (const v of list) s += (s === '' || v < 0 ? '' : ' ') + v; return s }
export const num = (v, places = 0) => { const p = 10 ** places; let s = String(Math.round(v * p) / p); return s.replace(/^(-?)0\./, '$1.') }
// Straight lines through whole-number points.
export const straight = (points, isShut = true) => {
  const p = points.map(([x, y]) => [Math.round(x), Math.round(y)])
  let s = `M${pack(p[0])}`, [x, y] = p[0], l = []
  for (const [a, b] of p.slice(1)) { if (a === x && b === y) continue; l.push(a - x, b - y); x = a; y = b }
  return s + (l.length ? 'l' + pack(l) : '') + (isShut ? 'z' : '')
}
// A smooth curve that leans on its points. Points sit on even numbers, so the halfway points are whole and exact.
export const curve = (points, isShut = true) => {
  let p = points.map(([x, y]) => [2 * Math.round(x / 2), 2 * Math.round(y / 2)])
  p = p.filter((q, i) => i === 0 || q[0] !== p[i - 1][0] || q[1] !== p[i - 1][1])
  if (isShut && p.length > 1 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop()
  if (p.length < 3) return p.length < 2 ? '' : straight(p, false)
  const half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = p.length
  const start = isShut ? half(p[n - 1], p[0]) : p[0], first = isShut ? 0 : 1
  let at = half(p[first], p[(first + 1) % n])
  let s = `M${pack(start)}q${pack([p[first][0] - start[0], p[first][1] - start[1], at[0] - start[0], at[1] - start[1]])}`, l = []
  for (let i = first + 1; i < (isShut ? n : n - 1); i++) { const to = half(p[i], p[(i + 1) % n]); l.push(to[0] - at[0], to[1] - at[1]); at = to }
  if (l.length) s += 't' + pack(l)
  return isShut ? s + 'z' : s + 'l' + pack([p[n - 1][0] - at[0], p[n - 1][1] - at[1]])
}

// ---- The same path in fewer characters ----
// Each step is written from the start of the page or from the last point, whichever is shorter. Nothing moves.
const TAKES = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 }
export const tighten = d => {
  const parts = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g)
  let out = '', last = '', x = 0, y = 0, sx = 0, sy = 0, i = 0, cmd = ''
  const write = (c, nums) => {
    const texts = nums.map(v => num(v, 3))
    // A run of the same letter needs it once; lines may follow a move without one.
    let s = c === last || (last === 'M' && c === 'L') || (last === 'm' && c === 'l') ? '' : c
    texts.forEach((t, k) => { s += (k === 0 && s !== '') || t[0] === '-' ? t : ' ' + t })
    return s
  }
  while (i < parts.length) {
    if (/[a-zA-Z]/.test(parts[i])) cmd = parts[i++]
    const C = cmd.toUpperCase(), isRel = cmd !== C, n = TAKES[C], raw = parts.slice(i, i + n).map(Number); i += n
    if (C === 'Z') { out += 'z'; last = 'z'; x = sx; y = sy; continue }
    const abs = raw.map((v, k) => {
      if (!isRel) return v
      if (C === 'H') return v + x
      if (C === 'V') return v + y
      if (C === 'A') return k === 5 ? v + x : k === 6 ? v + y : v
      return v + (k % 2 ? y : x)
    })
    const rel = abs.map((v, k) => C === 'H' ? v - x : C === 'V' ? v - y : C === 'A' ? (k === 5 ? v - x : k === 6 ? v - y : v) : v - (k % 2 ? y : x))
    let name = C, a = abs, r = rel
    if (C === 'L' && Math.abs(rel[1]) < 5e-4) { name = 'H'; a = [abs[0]]; r = [rel[0]] } else if (C === 'L' && Math.abs(rel[0]) < 5e-4) { name = 'V'; a = [abs[1]]; r = [rel[1]] }
    // An opening move is read as one from the page's corner.
    const one = write(name, a), two = out === '' ? one + '~' : write(name.toLowerCase(), r)
    if (two.length <= one.length) { out += two; last = name.toLowerCase() } else { out += one; last = name }
    if (C === 'H') x = abs[0]; else if (C === 'V') y = abs[0]; else { x = abs.at(-2); y = abs.at(-1) }
    if (C === 'M') { sx = x; sy = y; cmd = isRel ? 'l' : 'L' }
  }
  return out
}
// The order for many small strokes that keeps each next one near.
export const nearby = marks => {
  const left = marks.map(m => ({ m, at: m.match(/-?\d+/g).slice(0, 2).map(Number) })), out = []
  let [x, y] = [0, 0]
  while (left.length) {
    let best = 0, far = Infinity
    left.forEach(({ at }, i) => { const d = String(Math.abs(at[0] - x)).length * 1e5 + String(Math.abs(at[1] - y)).length * 1e5 + Math.hypot(at[0] - x, at[1] - y); if (d < far) { far = d; best = i } })
    const [one] = left.splice(best, 1); out.push(one.m); [x, y] = one.at
  }
  return out.join('')
}
