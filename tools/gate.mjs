// The great gate, 2000 units wide at its roof, feet at y 0, y down. One drawing serves every gate and the reflection.
import { hash, noise, smooth, mix, clamp, curve, straight, num } from './pen.mjs'
const S = 2000
// The water stands a little up the posts.
const LOW = 0.013
const X = x => Math.round(x * S), Y = y => Math.round(-y * S)
const P = (c, d, more = '') => `<path class="${c}" d="${d}"${more}/>`
const box = (x, y, hw, hh) => `M${X(x - hw)} ${Y(y + hh)}h${X(2 * hw)}v${X(2 * hh)}h${-X(2 * hw)}z`
const both = list => list.flatMap(([x, ...r]) => [[x, ...r], [-x, ...r]])
const boxes = list => list.map(b => box(...b)).join('')
const lift = x => 0.6 * Math.abs(x) ** 3
// A roof beam between heights y0 and y1 that sweeps up towards its ends, wider at its top by `slant`.
const sweep = (y0, y1, a0, a1) => {
  const p = (x, y) => `${X(x)} ${Y(y)}`
  const over = `M${p(-a1, y1 + lift(a1))}C${p(-a1 * 2 / 3, y1)} ${p(-a1 / 3, y1)} ${p(0, y1)}S${p(a1 * 2 / 3, y1)} ${p(a1, y1 + lift(a1))}`
  return over + `L${p(a0, y0 + lift(a0))}C${p(a0 * 2 / 3, y0)} ${p(a0 / 3, y0)} ${p(0, y0)}S${p(-a0 * 2 / 3, y0)} ${p(-a0, y0 + lift(a0))}z`
}
const sweepLine = (y, a) => { const p = (x, h) => `${X(x)} ${Y(h)}`; return `M${p(-a, y + lift(a))}C${p(-a * 2 / 3, y)} ${p(-a / 3, y)} ${p(0, y)}S${p(a * 2 / 3, y)} ${p(a, y + lift(a))}` }
const slantAt = ry => (ry - 0.64) * 0.34
const roof = (y0, y1, half) => sweep(y0, y1, half + slantAt(y0), half + slantAt(y1))
const pillar = (grow, y0, y1) => [-1, 1].map(s => {
  const at = (y, o) => `${X(s * (0.292 - 0.03 * y) + o * (0.0325 - 0.008 * y + grow))} ${Y(y)}`
  return `M${at(y0, -1)}L${at(y1, -1)} ${at(y1, 1)} ${at(y0, 1)}z`
}).join('')
// Grain: thin wandering strokes along the timber.
const grain = (n, seed, at) => { let d = ''; for (let i = 0; i < n; i++) d += curve(at(i, k => hash(i + seed * 31, k + seed)), false); return d }

export const gate = () => {
  let o = ''
  const rails = both([[0.293, 0.262, 0.13, 0.0125], [0.293, 0.13, 0.13, 0.0105]])
  const posts = both([[0.193, 0.1625, 0.0165, 0.1495], [0.393, 0.1625, 0.0165, 0.1495]])
  const grow = (list, by) => list.map(([x, y, a, b]) => [x, y, a + by, b + by])
  // The two great pillars.
  o += P('ink', pillar(0.0042, LOW, 0.645)) + P('red', pillar(0, LOW, 0.64))
  o += [-1, 1].map(s => `<path fill="url(#round)" d="${pillar(0, LOW, 0.64).split('z')[s < 0 ? 0 : 1]}z"/>`).join('')
  const up = (n, seed, low, high, mid, half) => grain(n, seed, (i, r) => {
    const s = i % 2 ? 1 : -1, across = (r(1) * 1.9 - 0.95), from = mix(low, high, r(2) * 0.75), to = Math.min(from + (high - low) * (0.12 + 0.5 * r(3)), high), pts = []
    for (let k = 0; k <= 4; k++) { const y = mix(from, to, k / 4); pts.push([X(s * mid(y) + across * half(y) * 0.92 + 0.0022 * (noise(i * 7 + seed, k * 1.3) - 0.5)), Y(y)]) }
    return pts
  })
  o += P('grain', up(38, 3, 0.09, 0.63, y => 0.292 - 0.03 * y, y => 0.0325 - 0.008 * y))
  // Dark sleeves at the feet, with a worn upper edge, and gilt bands over them.
  o += P('ink', [-1, 1].map(s => {
    const pts = [[X(s * 0.293 - 0.0345), Y(LOW)]]
    for (let k = 0; k <= 18; k++) pts.push([X(s * 0.29 + mix(-0.0335, 0.0335, k / 18)), Y(0.069 - 0.013 * noise(k * 1.7 + s * 9, 4) - (k % 2) * 0.004)])
    return straight([...pts, [X(s * 0.293 + 0.0345), Y(LOW)]])
  }).join(''), ' opacity=".88"')
  o += P('gold', boxes(both([[0.2893, 0.092, 0.0345, 0.0046], [0.2896, 0.08, 0.0345, 0.0016]]))) + `<path fill="url(#post)" d="${boxes(both([[0.2893, 0.0915, 0.0345, 0.0052]]))}"/>`
  o += P('ink', boxes(both([[0.273, 0.632, 0.0385, 0.0085]])))
  // The strut and its tablet. It reads "moon, sun", one over the other, as they are in this scene.
  o += P('ink', box(0, 0.585, 0.0425, 0.0535)) + P('gold', box(0, 0.585, 0.0385, 0.0495)) + P('goldDeep', box(0, 0.585, 0.0325, 0.0435)) + P('ink', box(0, 0.585, 0.0305, 0.0415))
  const T = pts => 'M' + pts.map(([x, y]) => `${X(x)} ${Y(0.585 + y)}`).join('L')
  o += `<path class="brush" d="M${X(-0.0105)} ${Y(0.6195)}q${X(0.0006)} ${X(0.02)} ${X(-0.0062)} ${X(0.0305)}M${X(-0.0105)} ${Y(0.6195)}l${X(0.021)} ${X(-0.0008)}q${X(0.0016)} ${X(0.017)} ${X(0.0004)} ${X(0.029)}l${X(-0.0044)} ${X(-0.003)}M${X(-0.0095)} ${Y(0.6105)}h${X(0.0165)}M${X(-0.0098)} ${Y(0.6018)}h${X(0.0168)}${T([[-0.0115, -0.0085], [-0.0112, -0.0355]])}${T([[-0.0115, -0.009], [0.011, -0.0083], [0.0112, -0.0355]])}${T([[-0.0095, -0.0212], [0.009, -0.0208]])}${T([[-0.0095, -0.0338], [0.0095, -0.0334]])}"/>`
  // The tie beam runs through the pillars; wedges hold it, and gilt covers hide the pegs.
  o += P('ink', boxes([[0, 0.51, 0.4, 0.0285]])) + P('red', box(0, 0.51, 0.396, 0.0245)) + P('shade', box(0, 0.4945, 0.396, 0.009)) + P('lit', box(0, 0.5315, 0.396, 0.002))
  const along = (n, seed, y0, y1, half, isRoof) => grain(n, seed, (i, r) => {
    const from = mix(-half, half * 0.8, r(1)), to = Math.min(from + half * (0.1 + 0.42 * r(2)), half), y = mix(y0, y1, r(3)), pts = []
    for (let k = 0; k <= 4; k++) { const x = mix(from, to, k / 4); pts.push([X(x), Y(y + (isRoof ? lift(x) : 0) + 0.0016 * (noise(i * 5 + seed, k * 1.1) - 0.5))]) }
    return pts
  })
  o += P('grain', along(20, 11, 0.488, 0.532, 0.38, false) + along(26, 12, 0.642, 0.684, 0.41, true) + along(26, 13, 0.691, 0.729, 0.45, true).replace(/^$/, ''))
  o += P('ink', boxes(grow(both([[0.337, 0.542, 0.0115, 0.0055], [0.243, 0.542, 0.0105, 0.0055]]), 0.003))) + P('red', boxes(both([[0.337, 0.542, 0.0115, 0.0055], [0.243, 0.542, 0.0105, 0.0055]])))
  o += P('ink', boxes(both([[0.391, 0.51, 0.0085, 0.0285]]))) + P('gold', boxes(both([[0.3915, 0.51, 0.0062, 0.0245]])))
  const flower = (x, y, r) => { let d = ''; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, b = a + Math.PI / 3, q = (t, m) => `${X(x + Math.cos(t) * r * m)} ${Y(y + Math.sin(t) * r * m)}`; d += (k ? '' : `M${q(a - Math.PI / 6, 0.82)}`) + `Q${q(a - 0.1, 1.36)} ${q(a + Math.PI / 6, 0.82)}` } return d + 'z' }
  o += P('ink', flower(0.277, 0.51, 0.0195) + flower(-0.277, 0.51, 0.0195)) + P('gold', flower(0.277, 0.51, 0.0152) + flower(-0.277, 0.51, 0.0152)) + P('ink', boxes(both([[0.277, 0.51, 0.0034, 0.0034]])))
  // Two roof beams, cut on a slant and capped with gilt, then the shingles.
  o += P('ink', roof(0.6345, 0.6895, 0.436)) + P('red', roof(0.6385, 0.6855, 0.432)) + P('shade', roof(0.6385, 0.655, 0.432)) + `<path class="litLine" d="${sweepLine(0.684, 0.44)}"/>`
  o += P('ink', roof(0.6845, 0.7345, 0.47)) + P('red', roof(0.6885, 0.7305, 0.466)) + P('shade', roof(0.6885, 0.7, 0.466)) + `<path class="litLine" d="${sweepLine(0.729, 0.488)}"/>`
  const cap = (y0, y1, half, w) => [-1, 1].map(s => { const c = (y, o) => { const x = half + slantAt(y) - o; return `${X(s * x)} ${Y(y + lift(x))}` }; return `M${c(y0, 0)}L${c(y1, 0)} ${c(y1, w)} ${c(y0, w)}z` }).join('')
  o += P('ink', cap(0.6385, 0.6855, 0.432, 0.019) + cap(0.6885, 0.7305, 0.466, 0.02)) + P('gold', cap(0.6385, 0.6855, 0.432, 0.0162) + cap(0.6885, 0.7305, 0.466, 0.0172)) + P('goldLine', cap(0.6425, 0.6815, 0.4285, 0.0095) + cap(0.6925, 0.7265, 0.4625, 0.0105))
  o += P('ink', roof(0.7295, 0.7705, 0.488)) + `<path class="goldLine2" d="${sweepLine(0.7335, 0.512)}"/>`
  for (let k = 0; k < 4; k++) o += `<path class="tile" stroke-dashoffset="${k % 2 ? 11 : 0}" d="${sweepLine(0.7412 + k * 0.0077, 0.5165 + k * 0.0024)}"/>`
  o += `<path class="ridge" d="${sweepLine(0.7698, 0.53)}"/>`
  // Four small posts brace the pillars, each pair tied across twice.
  o += P('ink', boxes(grow(rails, 0.0036))) + P('red', boxes(rails)) + P('shade', boxes(both([[0.293, 0.2545, 0.13, 0.005], [0.293, 0.1235, 0.13, 0.004]])))
  o += P('gold', boxes(both([[0.4195, 0.262, 0.0035, 0.0125], [0.4195, 0.13, 0.0035, 0.0105], [0.1665, 0.262, 0.0035, 0.0125], [0.1665, 0.13, 0.0035, 0.0105]])))
  o += P('ink', boxes(grow(posts, 0.0036))) + P('red', boxes(posts)) + posts.map(p => `<path fill="url(#post)" d="${box(...p)}"/>`).join('')
  o += P('grain', [0.193, 0.393].map((m, k) => up(15, 21 + k, 0.05, 0.3, () => m, () => 0.0165)).join('') + along(8, 31, 0.253, 0.271, 0.1, false).replace(/^/, ''))
  o += P('ink', boxes(both([[0.193, 0.0285, 0.0165, 0.0155], [0.393, 0.0285, 0.0165, 0.0155]])), ' opacity=".84"')
  o += P('ink', both([[0.193], [0.393]]).map(([x]) => `M${X(x - 0.0275)} ${Y(0.312)}L${X(x - 0.0175)} ${Y(0.3305)}h${X(0.035)}L${X(x + 0.0275)} ${Y(0.312)}z`).join(''))
  o += P('gold', boxes(both([[0.193, 0.3085, 0.0185, 0.0024], [0.393, 0.3085, 0.0185, 0.0024]])))
  // The straw rope between the pillars, laid in three strands, with tassels and folded paper.
  const sag = x => 0.437 + 0.62 * x * x, fat = x => 0.0185 * (1 - 9 * x * x) + 0.004
  const edge = by => { const a = [], b = []; for (let k = -10; k <= 10; k++) { const x = k * 0.0264; a.push([X(x), Y(sag(x) + fat(x) + by)]); b.unshift([X(x), Y(sag(x) - fat(x) - by)]) } return straight([...a, ...b]) }
  o += P('ink', edge(0.004)) + P('straw', edge(0))
  let twist = '', fine = ''
  for (let k = -10; k <= 9; k++) {
    const at = (t, v) => { const x = (k + t) / 38 * 1 + 0.5 / 38 - v * 0.0135; return [X(x), Y(sag(x) + fat(x) * v)] }
    if (Math.abs(k + 0.5) / 38 > 0.262) continue
    twist += curve([at(0, -1), at(-0.12, -0.35), at(0.12, 0.35), at(0, 1)], false)
    for (const t of [0.22, 0.42, 0.62, 0.8]) fine += curve([at(t, -0.92), at(t - 0.1, -0.3), at(t + 0.1, 0.3), at(t, 0.92)], false)
  }
  o += `<path class="strawFine" d="${fine}"/><path class="strawTwist" d="${twist}"/>`
  let tuft = '', hair = '', knot = ''
  for (const tx of [-0.125, 0, 0.125]) {
    const top = sag(tx) - fat(tx) + 0.004
    tuft += `M${X(tx - 0.0055)} ${Y(top)}h${X(0.011)}l${X(0.0062)} ${X(0.062)}`
    for (let k = 0; k < 6; k++) tuft += `l${X(-0.00195)} ${k % 2 ? 7 : -9}l${X(-0.00195)} ${k % 2 ? -5 : 7}`
    tuft += 'z'
    for (let k = -2; k <= 2; k++) hair += `M${X(tx + k * 0.0022)} ${Y(top - 0.012)}l${X(k * 0.0022)} ${X(0.046)}`
    knot += box(tx, top - 0.0095, 0.0068, 0.0024)
  }
  o += `<path class="straw edged" d="${tuft}"/><path class="strawFine" d="${hair}"/>` + P('ink', knot)
  let sheet = '', fold = ''
  for (let i = 0; i < 4; i++) {
    const px = (i - 1.5) * 0.125, top = sag(px) - fat(px) + 0.006
    for (let j = 0; j < 4; j++) {
      const x = px + ((j % 2) - 0.5) * 0.019 + (j - 1.5) * 0.0035, y = top - j * 0.0262
      sheet += `M${X(x - 0.0125)} ${Y(y)}h${X(0.025)}l${X(-0.0065)} ${X(0.0262)}h${X(-0.025)}z`
      fold += `M${X(x - 0.0125)} ${Y(y)}h${X(0.025)}l${X(-0.0022)} ${X(0.0088)}z`
    }
  }
  o += `<path class="paper edged" d="${sheet}"/>` + P('foldShade', fold)
  return o
}
// Snow lies on the roof and the caps in winter.
export const snow = () => {
  let o = ''
  {
    const over = [], under = []
    for (let k = 0; k <= 44; k++) {
      const x = mix(-0.528, 0.528, k / 44), end = smooth(0.53, 0.49, Math.abs(x)), h = (0.019 + 0.013 * noise(x * 17 + 40, 3) + 0.004 * noise(x * 61, 8)) * end
      over.push([X(x), Y(0.7692 + lift(x) + h)]); under.unshift([X(x), Y(0.7692 + lift(x) - (0.004 + 0.0062 * noise(x * 46 + 9, 5) * end))])
    }
    o += P('snow', curve([...over, ...under])) + `<path class="snowShade" d="${curve([...over.map(([x, y]) => [x, Math.round(y + 12)]).slice(2, -2), ...under.slice(2, -2)])}"/>`
    o += P('snow', both([[0.193], [0.393]]).map(([x], k) => curve([[X(x - 0.018), Y(0.3295)], [X(x - 0.0165), Y(0.339)], [X(x - 0.004), Y(0.3425 + 0.002 * k)], [X(x + 0.011), Y(0.3405)], [X(x + 0.0185), Y(0.333)], [X(x + 0.016), Y(0.3285)]])).join('') + boxes(both([[0.2935, 0.2755, 0.079, 0.0022]])))
  }
  return o
}
// Its outline alone, for haze and shadow.
export const gateShape = () => pillar(0.004, LOW, 0.645) + boxes([[0, 0.51, 0.4, 0.0285], [0, 0.585, 0.042, 0.053], ...both([[0.293, 0.262, 0.134, 0.016], [0.293, 0.13, 0.134, 0.014], [0.193, 0.156, 0.02, 0.175], [0.393, 0.156, 0.02, 0.175]])]) + roof(0.6345, 0.79, 0.47)
