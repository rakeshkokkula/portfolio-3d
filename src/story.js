import * as THREE from 'three'

/* The story path. Scroll progress t (0..1) moves through these keyframes.
   x/z: avatar position. cam/look: camera and look-at point as offsets from the
   avatar. ui: which card shows. pose: pose while standing (while moving he
   walks). r: facing while standing (0 = toward the road). hide: inside a
   building, out of sight. */
const IN = -11.5 // just inside a building's front wall (front face is z = -9)
const DOOR = -8.4

// enter one of the past offices: walk to the door, in, pause, back out
function visit(x, t0, ui, cam, look) {
  const d = 0.015
  return [
    { t: t0, x: x - 4, z: -6, ui, cam, look },
    { t: t0 + d, x, z: DOOR, ui, cam, look },
    { t: t0 + d * 2, x, z: IN, ui, cam, look },
    { t: t0 + d * 3, x, z: IN, ui, cam, look },
    { t: t0 + d * 4, x, z: DOOR, ui, cam, look },
    { t: t0 + d * 5, x: x + 4, z: -6, ui: 'walk', cam, look },
  ]
}

const DESK = { x: 224.6, z: -18.2 } // Rakesh's desk inside the AllServ Technologies tower

export const KEYS = [
  { t: 0.0, x: 0, z: -6, r: 0.25, pose: 'point', ui: 'intro', cam: [0.7, 1.3, 4.4], look: [-1.1, 1.1, 0] },
  { t: 0.012, x: 0, z: -6, r: 0.25, pose: 'point', ui: 'intro', cam: [0.7, 1.3, 4.4], look: [-1.1, 1.1, 0] },
  { t: 0.08, x: 6, z: -6, ui: 'walk', cam: [-5, 2.4, 9], look: [3, 1.4, -2] },
  { t: 0.16, x: 33, z: -6, ui: 'college', cam: [-9, 3, 10.5], look: [7, 3, -6] },
  { t: 0.185, x: 40, z: -6.4, ui: 'college', cam: [-6, 2.6, 9], look: [2, 3, -5] },
  { t: 0.215, x: 40, z: -13, ui: 'college', cam: [2, 2.6, 9.5], look: [0, 2.8, -5] },
  { t: 0.24, x: 40, z: -13, r: Math.PI, ui: 'years', cam: [10, 9, 24], look: [0, 4, -8] },
  { t: 0.265, x: 40, z: -13, r: 0, pose: 'grad', ui: 'grad', cam: [2, 1.9, 7], look: [-0.3, 2.4, -2] },
  { t: 0.305, x: 40.3, z: -6.4, ui: 'grad', cam: [1.9, 1.35, 7.2], look: [-0.3, 3.1, -2.6] },
  { t: 0.32, x: 43, z: -6, ui: 'walk', cam: [-6, 2.6, 10], look: [5, 2, -3] },
  ...visit(95, 0.365, 'oneteksol', [-9, 6, 21], [3, 3.5, -7]),
  ...visit(130, 0.49, 'musquare', [-17, 4, 32], [10, 9, -7]),
  ...visit(172, 0.615, 'allserv-events', [-27, 7, 52], [12, 11, -8]),
  // the current company: into the tower, across the office, sit down and type
  { t: 0.74, x: 216, z: -6, ui: 'allserv-tech', cam: [-36, 7, 84], look: [16, 26, -10] },
  { t: 0.765, x: 219, z: -6, r: 0.9, ui: 'allserv-tech', cam: [-36, 7, 84], look: [13, 26, -10] },
  { t: 0.79, x: 222, z: DOOR, ui: 'allserv-tech', cam: [-3, 2.6, 7.5], look: [1, 2.2, -4] },
  { t: 0.81, x: 222, z: -11, ui: 'office', cam: [2.4, 2.2, 1.3], look: [-0.6, 1.2, -3] },
  { t: 0.84, x: 224.2, z: -16.4, ui: 'office', cam: [2.8, 2.2, 2.6], look: [-0.6, 1.1, -2] },
  { t: 0.86, x: DESK.x + 0.7, z: DESK.z, ui: 'office', cam: [3, 2, 2.6], look: [-0.7, 1, -0.4] },
  { t: 0.885, x: DESK.x, z: DESK.z, r: -Math.PI / 2, pose: 'typing', ui: 'desk', cam: [-1.1, 1.62, 2.1], look: [-0.35, 1.05, -0.1] },
  { t: 0.94, x: DESK.x, z: DESK.z, r: -Math.PI / 2, pose: 'typing', ui: 'desk', cam: [-0.9, 1.68, 2.4], look: [-0.35, 1.05, -0.1] },
  { t: 1.0, x: DESK.x, z: DESK.z, r: -Math.PI / 2, pose: 'typing', ui: 'contact', cam: [0.6, 2.0, 3.6], look: [-0.6, 1.0, -0.4] },
]

// where each timeline year / building jumps to
export const JUMPS = {
  2016: 0.16, 2019: 0.28, 2020: 0.4, 2022: 0.525, 2023: 0.65, 2026: 0.77,
  college: 0.18, grad: 0.28, oneteksol: 0.4, musquare: 0.525, 'allserv-events': 0.65, 'allserv-tech': 0.77,
}

const ss = (a) => a * a * (3 - 2 * a)

export function sample(t, out) {
  t = THREE.MathUtils.clamp(t, 0, 1)
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0
  const e = ss(f)
  out.x = a.x + (b.x - a.x) * f
  out.z = a.z + (b.z - a.z) * f
  for (let k = 0; k < 3; k++) {
    out.cam[k] = a.cam[k] + (b.cam[k] - a.cam[k]) * e
    out.look[k] = a.look[k] + (b.look[k] - a.look[k]) * e
  }
  out.moving = a.x !== b.x || a.z !== b.z
  out.ui = f < 0.5 ? a.ui : b.ui
  const stand = f < 0.5 ? a : b
  out.pose = stand.pose || (out.ui === 'grad' ? 'grad' : 'idle')
  out.r = stand.r
  out.grad = a.ui === 'grad' || b.ui === 'grad'
  return out
}

/* "Story distance": walking segments count their length in metres, pauses and
   camera-only moves count as a short virtual distance, so the follower in
   App.jsx can move along the story at a steady walking pace. */
const HOLD_M = 260 // metres of story distance per 1.0 of t while standing
const SEG = KEYS.slice(0, -1).map((a, i) => {
  const b = KEYS[i + 1]
  const real = Math.hypot(b.x - a.x, b.z - a.z)
  return { a, b, len: Math.max(real, (b.t - a.t) * HOLD_M) }
})
let acc = 0
for (const s of SEG) {
  s.s0 = acc
  acc += s.len
}
export const TOTAL = acc

export function tToS(t) {
  t = THREE.MathUtils.clamp(t, 0, 1)
  for (const s of SEG) if (t <= s.b.t) return s.s0 + (s.b.t > s.a.t ? (t - s.a.t) / (s.b.t - s.a.t) : 0) * s.len
  return TOTAL
}
export function sToT(d) {
  d = THREE.MathUtils.clamp(d, 0, TOTAL)
  for (const s of SEG) if (d <= s.s0 + s.len) return s.a.t + ((d - s.s0) / s.len) * (s.b.t - s.a.t)
  return 1
}
