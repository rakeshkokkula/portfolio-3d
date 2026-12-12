import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import * as THREE from 'three'
import { COMPANIES, COLLEGE, ROAD_END } from './data'

/* time of day: everything light-related reads from T */
export const TIMES = {
  night: {
    key: 'night',
    sky: { top: [0.03, 0.04, 0.12], mid: [0.16, 0.11, 0.3], low: [0.7, 0.34, 0.33], hor: [0.95, 0.58, 0.4], glow: [1.0, 0.5, 0.25], sun: [0.55, 0.04, -0.83] },
    fog: ['#2a1f3d', 70, 260], hemi: ['#8a7bd0', '#2a1c2a', 0.9], amb: ['#ffd9b0', 0.15],
    sun: { color: '#ffb27a', int: 1.6, pos: [60, 40, 30] },
    win: 1, lamp: 1, pool: 1, glow: 1, sign: 1, stars: true,
    skyline: { frame: '#0f1424', off: '#1a2238', on: ['#ffd38a', '#ffe6b3', '#ffc46b', '#cfe6ff'] },
    exposure: 1.05, bloom: 0.85,
  },
  morning: {
    key: 'morning',
    sky: { top: [0.2, 0.45, 0.82], mid: [0.45, 0.68, 0.92], low: [0.85, 0.88, 0.9], hor: [1.0, 0.9, 0.76], glow: [1.0, 0.85, 0.6], sun: [0.45, 0.35, -0.82] },
    fog: ['#cfe0f0', 90, 340], hemi: ['#d6ebff', '#7c8a5c', 1.35], amb: ['#ffffff', 0.35],
    sun: { color: '#fff1d6', int: 2.8, pos: [45, 70, 40] },
    win: 0.06, lamp: 0.04, pool: 0, glow: 0.15, sign: 0.35, stars: false,
    skyline: { frame: '#9aa6b8', off: '#5f7290', on: ['#c4d8ec', '#a9c3de', '#d9e6f2'] },
    exposure: 1.0, bloom: 0.25,
  },
}
export let T = TIMES.night

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */
export function rng(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cache = {}
export const mat = (c, o = {}) => {
  const k = c + JSON.stringify(o)
  if (!cache[k]) cache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o })
  return cache[k]
}

export const B = ({ p = [0, 0, 0], s = [1, 1, 1], c = '#888', r, m, shadow = true }) => (
  <mesh position={p} rotation={r} castShadow={shadow} receiveShadow material={m || mat(c)}>
    <boxGeometry args={s} />
  </mesh>
)
const Cyl = ({ p, r = 0.5, rTop, h = 1, c = '#888', seg = 16, rot, m }) => (
  <mesh position={p} rotation={rot} castShadow receiveShadow material={m || mat(c)}>
    <cylinderGeometry args={[rTop ?? r, r, h, seg]} />
  </mesh>
)

/* window grid texture: lit/unlit panes, used as map + emissive map */
const texCache = {}
function windowTex(cols, rows, seed, { lit = 0.62, frame = '#121829', on = ['#ffd38a', '#ffe6b3', '#ffc46b', '#cfe6ff'], off = '#26324d', style = 'punch' } = {}) {
  const key = [cols, rows, seed, lit, frame, style].join('|')
  if (texCache[key]) return texCache[key]
  const cw = 32, ch = 32
  const mk = () => {
    const c = document.createElement('canvas')
    c.width = cols * cw
    c.height = rows * ch
    return c
  }
  const c = mk(), e = mk()
  const g = c.getContext('2d'), ge = e.getContext('2d')
  g.fillStyle = frame
  g.fillRect(0, 0, c.width, c.height)
  ge.fillStyle = '#000'
  ge.fillRect(0, 0, e.width, e.height)
  const r = rng(seed)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const isOn = r() < lit
      const col = isOn ? on[Math.floor(r() * on.length)] : off
      const rect = style === 'glass' ? [x * cw + 2, y * ch + 3, cw - 4, ch - 6] : [x * cw + 7, y * ch + 6, cw - 14, ch - 12]
      g.fillStyle = col
      g.fillRect(...rect)
      if (isOn) {
        ge.fillStyle = col
        ge.fillRect(...rect)
      }
      if (isOn && r() < 0.3) {
        for (const k of [g, ge]) {
          k.fillStyle = 'rgba(0,0,0,0.35)' // a blind / person silhouette
          k.fillRect(rect[0], rect[1], rect[2], rect[3] * 0.45)
        }
      }
    }
  const tx = (cv) => {
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  texCache[key] = { map: tx(c), emi: tx(e) }
  return texCache[key]
}

function litMat(tex, intensity = 1.6, rough = 0.6) {
  return new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.emi, emissive: '#ffffff', emissiveIntensity: intensity * T.win, roughness: rough, metalness: 0.1 })
}

/* glowing sign texture */
export function signTex(lines, { w = 1024, h = 160, bg = '#0d1120', fg = '#ffd9a0', accent = '#d4241f', size = 0.42, bar = true } = {}) {
  const key = lines.join('/') + w + h + bg + fg + size
  if (texCache[key]) return texCache[key]
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  if (bar) {
    g.fillStyle = accent
    g.fillRect(0, h - 10, w, 10)
  }
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const lh = h / (lines.length + 0.4)
  lines.forEach((l, i) => {
    // shrink long names so they always fit inside the board (8% margin each side)
    let px = Math.round(h * size / Math.max(1, lines.length * 0.75))
    g.font = `700 ${px}px Inter, Arial, sans-serif`
    const maxW = w * 0.84
    const tw = g.measureText(l).width
    if (tw > maxW) {
      px = Math.floor(px * (maxW / tw))
      g.font = `700 ${px}px Inter, Arial, sans-serif`
    }
    g.fillText(l, w / 2, lh * (i + 0.75))
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  texCache[key] = t
  return t
}

function Sign({ p, w, h, lines, r, opts, glow = 1.4 }) {
  const t = signTex(lines, opts)
  const m = useMemo(() => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: glow * T.sign, roughness: 0.4 }), [t, glow, T.key])
  return (
    <mesh position={p} rotation={r} material={m}>
      <planeGeometry args={[w, h]} />
    </mesh>
  )
}

/* soft light pool on the ground (cheap fake lamp light) */
let poolTex
function getPool() {
  if (poolTex) return poolTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,200,120,0.9)')
  gr.addColorStop(0.4, 'rgba(255,170,90,0.35)')
  gr.addColorStop(1, 'rgba(255,150,80,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  poolTex = new THREE.CanvasTexture(c)
  return poolTex
}
const Pool = ({ p, r = 4, o = 0.55, color = '#ffffff' }) => T.pool === 0 ? null : (
  <mesh position={p} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[r * 2, r * 2]} />
    <meshBasicMaterial map={getPool()} color={color} transparent opacity={o * T.pool} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
  </mesh>
)

/* ------------------------------------------------------------------ */
/*  sky                                                                */
/* ------------------------------------------------------------------ */
function Sky() {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Vector3() }, mid: { value: new THREE.Vector3() }, low: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3() }, sd: { value: new THREE.Vector3() } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vP; uniform vec3 top, mid, low, hor, glow, sd;
          void main(){
            float h = vP.y;
            vec3 c = mix(hor, low, smoothstep(-0.02,0.05,h));
            c = mix(c, mid, smoothstep(0.05,0.22,h));
            c = mix(c, top, smoothstep(0.22,0.6,h));
            // sun glow toward +x / -z
            float s = max(dot(normalize(vP), normalize(sd)), 0.);
            c += glow*pow(s,24.)*0.9 + glow*pow(s,4.)*0.15;
            gl_FragColor = vec4(c,1.);
          }`,
      }),
    []
  )
  const k = T.sky
  ;['top', 'mid', 'low', 'hor', 'glow'].forEach((n) => m.uniforms[n].value.set(...k[n]))
  m.uniforms.sd.value.set(...k.sun)
  return (
    <mesh material={m} scale={900}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/*  ground, road, sidewalks, lamps                                     */
/* ------------------------------------------------------------------ */
const X0 = -40

function Road() {
  const len = ROAD_END - X0
  const cx = (ROAD_END + X0) / 2
  const dashes = useMemo(() => {
    const a = []
    for (let x = X0; x < ROAD_END; x += 4.5) a.push(x)
    return a
  }, [])
  return (
    <group>
      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.02, -40]} receiveShadow material={mat('#25352f')}>
        <planeGeometry args={[len + 400, 260]} />
      </mesh>
      {/* asphalt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0, 0]} receiveShadow material={mat('#2a2e3a', { roughness: 0.6 })}>
        <planeGeometry args={[len, 9]} />
      </mesh>
      {dashes.map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.01, 0]} material={mat('#e8dcc0', { emissive: '#e8dcc0', emissiveIntensity: 0.15 })}>
          <planeGeometry args={[2, 0.16]} />
        </mesh>
      ))}
      {[-4.1, 4.1].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.01, z]} material={mat('#cfc6b0')}>
          <planeGeometry args={[len, 0.1]} />
        </mesh>
      ))}
      {/* sidewalks + curbs */}
      <B p={[cx, 0.08, -6]} s={[len, 0.16, 3]} c="#5a5c66" />
      <B p={[cx, 0.08, 6]} s={[len, 0.16, 3]} c="#5a5c66" />
      <B p={[cx, 0.1, -4.55]} s={[len, 0.2, 0.15]} c="#8a8a90" />
      <B p={[cx, 0.1, 4.55]} s={[len, 0.2, 0.15]} c="#8a8a90" />
      {/* paving joints */}
      {dashes.map((x) => (
        <mesh key={'j' + x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.165, -6]} material={mat('#4a4c55')}>
          <planeGeometry args={[0.05, 3]} />
        </mesh>
      ))}
    </group>
  )
}

function Lamp({ x, z, flip }) {
  const dir = flip ? 1 : -1
  return (
    <group position={[x, 0.16, z]}>
      <Cyl p={[0, 2.4, 0]} r={0.07} rTop={0.05} h={4.8} c="#30343f" />
      <B p={[0, 4.75, dir * 0.55]} s={[0.08, 0.08, 1.1]} c="#30343f" />
      <B p={[0, 4.68, dir * 1.05]} s={[0.36, 0.12, 0.55]} c="#2a2e38" />
      <mesh position={[0, 4.6, dir * 1.05]} material={mat(T.key === 'night' ? '#ffe2a8' : '#d9dde2', { emissive: '#ffcf80', emissiveIntensity: 6 * T.lamp })}>
        <boxGeometry args={[0.3, 0.04, 0.45]} />
      </mesh>
      <Pool p={[0, 0.03, dir * 1.05]} r={3.6} o={0.6} />
    </group>
  )
}

function Lamps() {
  const xs = useMemo(() => {
    const a = []
    for (let x = -30; x < ROAD_END; x += 16) a.push(x)
    return a
  }, [])
  return (
    <>
      {xs.map((x, i) => (
        <group key={x}>
          <Lamp x={x} z={-7.2} flip />
          <Lamp x={x + 8} z={7.2} />
        </group>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/*  trees + scatter                                                    */
/* ------------------------------------------------------------------ */
function Tree({ p, s = 1, kind = 0 }) {
  return (
    <group position={p} scale={s}>
      <Cyl p={[0, 0.9, 0]} r={0.13} rTop={0.09} h={1.8} c="#3b2a20" />
      {kind === 0 ? (
        <>
          <mesh position={[0, 2.4, 0]} castShadow material={mat('#1f4a3a', { flatShading: true })}>
            <icosahedronGeometry args={[1.1, 0]} />
          </mesh>
          <mesh position={[0.5, 2.0, 0.3]} castShadow material={mat('#25573f', { flatShading: true })}>
            <icosahedronGeometry args={[0.7, 0]} />
          </mesh>
        </>
      ) : (
        <mesh position={[0, 2.5, 0]} castShadow material={mat('#1b4236', { flatShading: true })}>
          <coneGeometry args={[0.9, 2.6, 7]} />
        </mesh>
      )}
    </group>
  )
}

function Trees() {
  const list = useMemo(() => {
    const r = rng(42)
    const a = []
    for (let x = -36; x < ROAD_END; x += 7 + r() * 4) {
      a.push({ p: [x, 0.16, 8.2 + r() * 1.5], s: 0.8 + r() * 0.5, k: r() < 0.3 ? 1 : 0 })
    }
    // far side: only in the gaps between campus and offices
    const busy = [[2, 78], ...COMPANIES.map((c) => [c.x - c.w / 2 - 3, c.x + c.w / 2 + 3])]
    for (let x = -36; x < ROAD_END; x += 4 + r() * 4) {
      if (busy.some(([a0, a1]) => x > a0 && x < a1)) continue
      a.push({ p: [x, 0, -10 - r() * 8], s: 0.9 + r() * 0.6, k: r() < 0.4 ? 1 : 0 })
    }
    return a
  }, [])
  return list.map((t, i) => <Tree key={i} p={t.p} s={t.s} kind={t.k} />)
}

/* ------------------------------------------------------------------ */
/*  background skyline                                                 */
/* ------------------------------------------------------------------ */
function Skyline() {
  const blocks = useMemo(() => {
    const r = rng(9)
    const a = []
    for (let row = 0; row < 2; row++)
      for (let x = X0 - 40; x < ROAD_END + 60; x += 7 + r() * 6) {
        const w = 5 + r() * 6
        const h = (row ? 16 : 7) + r() * (row ? 30 : 12)
        const d = 6 + r() * 5
        const z = row ? -120 - r() * 25 : -70 - r() * 12
        a.push({ x, z, w, h, d, seed: Math.floor(r() * 1e6), lit: 0.25 + r() * 0.35 })
      }
    return a
  }, [])
  return blocks.map((b, i) => {
    const t = windowTex(Math.max(3, Math.round(b.w / 1.6)), Math.max(4, Math.round(b.h / 2.2)), b.seed, { lit: b.lit, frame: T.skyline.frame, off: T.skyline.off, on: T.skyline.on })
    const side = litMat(t, 1.5, 0.8)
    const roof = mat('#141a2a')
    return (
      <mesh key={i} position={[b.x, b.h / 2, b.z]} material={[side, side, roof, roof, side, side]}>
        <boxGeometry args={[b.w, b.h, b.d]} />
      </mesh>
    )
  })
}

/* ------------------------------------------------------------------ */
/*  college campus                                                     */
/* ------------------------------------------------------------------ */
function College({ onPick }) {
  const x = COLLEGE.x
  const front = windowTex(22, 4, 11, { lit: 0.7, frame: '#d9c3a0', off: '#5d6b80', on: ['#ffe0a3', '#ffd38a', '#fff0cc'] })
  const wing = windowTex(10, 3, 12, { lit: 0.6, frame: '#d9c3a0', off: '#5d6b80', on: ['#ffe0a3', '#ffd38a'] })
  const frontM = useMemo(() => litMat(front, 1.8, 0.8), [front, T.key])
  const wingM = useMemo(() => litMat(wing, 1.8, 0.8), [wing, T.key])
  const wall = mat('#cdb48d')
  const trim = mat('#8c3b2a')
  const roofM = mat('#6e3426')
  return (
    <group position={[x, 0, 0]} onClick={(e) => { e.stopPropagation(); onPick?.('college') }} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
      {/* lawn */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -24]} receiveShadow material={mat('#2c4a34')}>
        <planeGeometry args={[70, 32]} />
      </mesh>
      {/* driveway from gate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, -14]} receiveShadow material={mat('#6b6458')}>
        <planeGeometry args={[5, 12]} />
      </mesh>
      {/* boundary wall with railings */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <B p={[s * 20, 0.6, -8.2]} s={[32, 1.2, 0.45]} m={wall} />
          <B p={[s * 20, 1.24, -8.2]} s={[32, 0.1, 0.55]} m={trim} />
          {Array.from({ length: 16 }).map((_, i) => (
            <B key={i} p={[s * (5 + i * 2), 1.6, -8.2]} s={[0.07, 0.7, 0.07]} c="#22252c" />
          ))}
        </group>
      ))}
      {/* gate: pillars + arch + name board */}
      {[-1, 1].map((s) => (
        <group key={'p' + s} position={[s * 3.4, 0, -8.2]}>
          <B p={[0, 2.6, 0]} s={[1.1, 5.2, 1.1]} m={wall} />
          <B p={[0, 5.3, 0]} s={[1.35, 0.25, 1.35]} m={trim} />
          <mesh position={[0, 5.65, 0]} material={mat('#ffe2a8', { emissive: '#ffcf80', emissiveIntensity: 4 * T.lamp })}>
            <sphereGeometry args={[0.26, 16, 12]} />
          </mesh>
          <Pool p={[0, 0.06, 1.2]} r={3.2} o={0.5} />
        </group>
      ))}
      <B p={[0, 5.0, -8.2]} s={[7.9, 1.6, 0.6]} m={trim} />
      <Sign p={[0, 5.0, -7.88]} w={7.6} h={1.35} lines={['MALLA REDDY COLLEGE OF', 'ENGINEERING & TECHNOLOGY']} opts={{ w: 1400, h: 250, bg: '#7a2f22', fg: '#ffe7b8', accent: '#f2b134', size: 0.36 }} glow={1.5} />
      <Sign p={[0, 5.0, -8.52]} w={7.6} h={1.35} r={[0, Math.PI, 0]} lines={['MRCET']} opts={{ w: 1400, h: 250, bg: '#7a2f22', fg: '#ffe7b8', accent: '#f2b134', size: 0.5 }} glow={1.2} />
      {/* main block */}
      <group position={[0, 0, -30]}>
        <mesh position={[0, 4.5, 0]} castShadow receiveShadow material={[wall, wall, roofM, wall, frontM, wall]}>
          <boxGeometry args={[34, 9, 9]} />
        </mesh>
        <B p={[0, 9.15, 0]} s={[34.6, 0.3, 9.6]} m={trim} />
        {/* side wings */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 21, 3.4, 3]} castShadow receiveShadow material={[wingM, wingM, roofM, wall, wingM, wall]}>
            <boxGeometry args={[9, 6.8, 13]} />
          </mesh>
        ))}
        {/* central tower with emblem clock */}
        <B p={[0, 7.5, 4.3]} s={[8, 15, 1.2]} m={wall} />
        <B p={[0, 15.1, 4.3]} s={[8.6, 0.4, 1.6]} m={trim} />
        <mesh position={[0, 16.6, 4.3]} castShadow material={roofM}>
          <coneGeometry args={[3.6, 2.8, 4]} />
        </mesh>
        <mesh position={[0, 12.4, 4.95]} material={mat('#fff1d0', { emissive: '#ffd890', emissiveIntensity: 2.2 * T.glow })}>
          <circleGeometry args={[1.25, 32]} />
        </mesh>
        <mesh position={[0, 12.4, 4.97]} material={trim}>
          <ringGeometry args={[1.25, 1.45, 32]} />
        </mesh>
        <B p={[0, 12.7, 4.98]} s={[0.12, 0.8, 0.02]} c="#2a1a12" shadow={false} />
        <B p={[0.25, 12.4, 4.98]} s={[0.6, 0.1, 0.02]} c="#2a1a12" shadow={false} />
        {/* portico columns + steps */}
        {[-3, -1, 1, 3].map((cx) => (
          <Cyl key={cx} p={[cx, 2.6, 6.3]} r={0.3} h={5.2} c="#efe2c8" />
        ))}
        <B p={[0, 5.4, 6.3]} s={[8.4, 0.5, 1.6]} m={trim} />
        <B p={[0, 0.15, 7.5]} s={[9, 0.3, 2.6]} c="#b8a789" />
        <B p={[0, 0.4, 7.1]} s={[8, 0.3, 1.8]} c="#c4b394" />
        <mesh position={[0, 2.2, 4.95]} material={mat('#ffdca0', { emissive: '#ffc977', emissiveIntensity: 2.5 * T.glow })}>
          <planeGeometry args={[2.4, 3.6]} />
        </mesh>
      </group>
      {/* flagpole */}
      <Cyl p={[-9, 5, -14]} r={0.07} h={10} c="#c9c9cf" />
      <group position={[-8.1, 9.2, -14]}>
        <B p={[0, 0.45, 0]} s={[1.8, 0.3, 0.02]} c="#ff8a1c" shadow={false} />
        <B p={[0, 0.15, 0]} s={[1.8, 0.3, 0.02]} c="#f4f4f4" shadow={false} />
        <B p={[0, -0.15, 0]} s={[1.8, 0.3, 0.02]} c="#138a3c" shadow={false} />
      </group>
      {/* campus trees + lamp pools */}
      {[-14, -22, -28, 13, 20, 27].map((tx, i) => (
        <Tree key={tx} p={[tx, 0, -12 - (i % 3) * 1.5]} s={1.1} kind={i % 2} />
      ))}
      <Pool p={[0, 0.06, -20]} r={5} o={0.35} />
      <Pool p={[0, 0.06, -24]} r={7} o={0.25} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  company buildings                                                  */
/* ------------------------------------------------------------------ */
function Billboard({ p, label, color, r }) {
  return (
    <group position={p} rotation={r}>
      <B p={[-1.6, -1.1, 0]} s={[0.12, 2.2, 0.12]} c="#30343f" />
      <B p={[1.6, -1.1, 0]} s={[0.12, 2.2, 0.12]} c="#30343f" />
      <Sign p={[0, 0.6, 0.05]} w={4.2} h={1.5} lines={[label]} opts={{ w: 700, h: 250, bg: '#0b1020', fg: color, accent: color, size: 0.42 }} glow={1.8} />
      <B p={[0, 0.6, -0.04]} s={[4.4, 1.7, 0.08]} c="#1a1f2e" />
    </group>
  )
}

function Company({ c, onPick }) {
  const { x, w, d, floors, kind, sign, accent } = c
  const h = floors * 3.2
  const style = kind === 'tower' || kind === 'glass' ? 'glass' : 'punch'
  const front = windowTex(Math.round(w / 1.6), floors * 2, c.seed, { lit: 0.5, frame: kind === 'office' ? '#3a3f4f' : '#0e1426', style, on: ['#ffd38a', '#fff0cc', '#cfe6ff', '#bfe3ff'] })
  const side = windowTex(Math.round(d / 1.6), floors * 2, c.seed + 1, { lit: 0.4, frame: kind === 'office' ? '#3a3f4f' : '#0e1426', style })
  const fm = useMemo(() => litMat(front, 0.75, kind === 'office' ? 0.8 : 0.25), [front, kind, T.key])
  const sm = useMemo(() => litMat(side, 0.6, kind === 'office' ? 0.8 : 0.25), [side, kind, T.key])
  const roof = mat('#1b2133')
  const beacon = useRef()
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.emissiveIntensity = 3 + Math.sin(clock.elapsedTime * 3) * 2.5
  })
  const z = -9 - d / 2
  return (
    <group position={[x, 0, z]} onClick={(e) => { e.stopPropagation(); onPick?.(c.key) }} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
      {/* plaza */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, d / 2 + 1.2]} receiveShadow material={mat('#3d404a')}>
        <planeGeometry args={[w + 6, 3]} />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow material={[sm, sm, roof, roof, fm, sm]}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* floor bands */}
      {Array.from({ length: floors }).map((_, i) => (
        <B key={i} p={[0, (i + 1) * 3.2, 0]} s={[w + 0.15, 0.12, d + 0.15]} c="#1a2030" shadow={false} />
      ))}
      {/* entrance canopy */}
      <B p={[0, 3.1, d / 2 + 1]} s={[Math.min(8, w * 0.6), 0.18, 2]} c="#20283a" />
      <mesh position={[0, 1.4, d / 2 + 0.02]} material={mat('#ffe4b0', { emissive: '#ffcf80', emissiveIntensity: 2.2 * T.glow })}>
        <planeGeometry args={[Math.min(5, w * 0.4), 2.6]} />
      </mesh>
      <Pool p={[0, 0.07, d / 2 + 1.6]} r={4} o={0.5} />
      {/* name on the roof edge + accent stripe */}
      <B p={[0, h + 0.9, d / 2 - 0.4]} s={[w * 0.92, 1.8, 0.3]} c="#0b1020" />
      <Sign p={[0, h + 0.9, d / 2 - 0.23]} w={w * 0.9} h={1.6} lines={[sign]} opts={{ w: Math.round((210 * w * 0.9) / 1.6), h: 210, bg: '#0b1020', fg: '#ffffff', accent, size: 0.5 }} glow={1.7} />
      <mesh position={[w / 2 + 0.01, h / 2, d / 2 - 0.6]} rotation={[0, Math.PI / 2, 0]} material={mat(accent, { emissive: accent, emissiveIntensity: 1.6 * T.sign })}>
        <planeGeometry args={[0.6, h]} />
      </mesh>
      {kind === 'tower' && (
        <>
          <B p={[0, h + 2.4, 0]} s={[w * 0.5, 1.2, d * 0.5]} c="#1b2133" />
          <Cyl p={[0, h + 5, 0]} r={0.12} h={4} c="#9aa0ad" />
          <mesh position={[0, h + 7.2, 0]}>
            <sphereGeometry args={[0.35, 16, 12]} />
            <meshStandardMaterial ref={beacon} color="#ff5a4e" emissive="#ff3b30" emissiveIntensity={4} />
          </mesh>
        </>
      )}
      {c.billboards?.map((b, i) => (
        <Billboard key={b.label} p={[-w / 4 + i * (w / 2), h + 3.3, 0]} label={b.label} color={b.color} />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  office inside the AllServ Technologies tower (current company)     */
/* ------------------------------------------------------------------ */
const codeCache = {}
function codeTex(seed) {
  if (codeCache[seed]) return codeCache[seed]
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 160
  const g = c.getContext('2d')
  g.fillStyle = '#0f1424'
  g.fillRect(0, 0, 256, 160)
  g.fillStyle = '#1b2236'
  g.fillRect(0, 0, 256, 12)
  ;['#ff5f56', '#ffbd2e', '#27c93f'].forEach((col, i) => {
    g.fillStyle = col
    g.beginPath()
    g.arc(8 + i * 10, 6, 3, 0, Math.PI * 2)
    g.fill()
  })
  const r = rng(seed)
  const cols = ['#7aa2f7', '#9ece6a', '#e0af68', '#bb9af7', '#7dcfff', '#c0caf5', '#f7768e']
  for (let y = 20; y < 156; y += 9) {
    let x = 10 + Math.floor(r() * 4) * 10
    while (x < 236 && r() > 0.12) {
      const w = 8 + r() * 34
      g.fillStyle = cols[Math.floor(r() * cols.length)]
      g.fillRect(x, y, Math.min(w, 246 - x), 4)
      x += w + 5
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  codeCache[seed] = t
  return t
}

/* sized from the typing animation (measured bone positions): hips at 0.47 m,
   fingertips at 0.67-0.70 m, about 0.56 m in front of the hips, spread over
   0.4 m sideways. Seat top 0.40, keyboard top 0.667 under the fingertips.
   Heights are from the office floor (0.065). */
const SEAT = 0.335 // seat top above the office floor
const TOP = 0.586 // desk top above the office floor

function Chair({ p, r = 0 }) {
  const dark = mat('#23262e', { roughness: 0.6 })
  return (
    <group position={p} rotation={[0, r, 0]}>
      <Cyl p={[0, 0.04, 0]} r={0.27} rTop={0.05} h={0.04} c="#16181d" seg={5} />
      <Cyl p={[0, (SEAT - 0.06) / 2 + 0.04, 0]} r={0.028} h={SEAT - 0.1} c="#9aa0ad" />
      <B p={[0.03, SEAT - 0.035, 0]} s={[0.46, 0.07, 0.46]} m={dark} />
      <B p={[0.25, SEAT + 0.28, 0]} s={[0.06, 0.52, 0.44]} m={dark} />
    </group>
  )
}

function Desk({ p, r = 0, seed = 1, empty = false }) {
  const screen = useMemo(() => new THREE.MeshStandardMaterial({ map: codeTex(seed), emissiveMap: codeTex(seed), emissive: '#ffffff', emissiveIntensity: 1.1, roughness: 0.3 }), [seed])
  const y = TOP
  return (
    <group position={p} rotation={[0, r, 0]}>
      {/* top + side panel legs (keeps the knee space free); user sits on +x, facing -x */}
      <B p={[0, y - 0.02, 0]} s={[0.75, 0.04, 1.5]} c="#d9cdb8" />
      {[-0.7, 0.7].map((z) => (
        <B key={z} p={[-0.05, (y - 0.04) / 2, z]} s={[0.6, y - 0.04, 0.04]} c="#30343f" />
      ))}
      <B p={[-0.33, (y - 0.04) * 0.6, 0]} s={[0.02, (y - 0.04) * 0.5, 1.36]} c="#30343f" />
      {/* monitor */}
      <B p={[-0.22, y + 0.01, 0]} s={[0.14, 0.02, 0.22]} c="#1a1c22" />
      <B p={[-0.25, y + 0.13, 0]} s={[0.03, 0.22, 0.05]} c="#1a1c22" />
      <B p={[-0.24, y + 0.38, 0]} s={[0.035, 0.38, 0.64]} c="#121318" />
      <mesh position={[-0.221, y + 0.38, 0]} rotation={[0, Math.PI / 2, 0]} material={screen}>
        <planeGeometry args={[0.6, 0.34]} />
      </mesh>
      {/* keyboard right under the hands, mouse, mug, notebook */}
      <B p={[0.08, y + 0.008, -0.05]} s={[0.16, 0.016, 0.46]} c="#2a2d36" />
      <B p={[0.08, y + 0.0165, -0.05]} s={[0.14, 0.002, 0.43]} c="#3a3e4a" />
      <B p={[0.1, y + 0.01, -0.38]} s={[0.1, 0.02, 0.06]} c="#2a2d36" />
      <Cyl p={[-0.05, y + 0.05, -0.52]} r={0.04} h={0.1} c="#d4241f" />
      <B p={[0.02, y + 0.008, 0.55]} s={[0.22, 0.015, 0.16]} c="#f2b134" r={[0, 0.3, 0]} />
      {!empty && <Chair p={[0.64, 0, 0]} />}
    </group>
  )
}

function Plant({ p, s = 1 }) {
  return (
    <group position={p} scale={s}>
      <Cyl p={[0, 0.22, 0]} r={0.16} rTop={0.2} h={0.44} c="#e9e4dc" />
      <mesh position={[0, 0.75, 0]} castShadow material={mat('#2f7a4f', { flatShading: true })}>
        <icosahedronGeometry args={[0.36, 0]} />
      </mesh>
      <mesh position={[0.12, 1.05, 0.05]} castShadow material={mat('#3b8f5c', { flatShading: true })}>
        <icosahedronGeometry args={[0.24, 0]} />
      </mesh>
    </group>
  )
}

export function Office() {
  const c = COMPANIES.find((k) => k.kind === 'tower')
  const cx = c.x
  const zf = -9.25 // inside of the front wall
  const zb = -9 - c.d + 0.25
  const xl = cx - c.w / 2 + 0.25
  const xr = cx + c.w / 2 - 0.25
  const H = 3.12
  const W = xr - xl, D = zf - zb
  const zc = (zf + zb) / 2
  const wall = mat('#ece7df', { side: THREE.DoubleSide })
  const accent = mat('#232c4d', { side: THREE.DoubleSide })
  const night = T.key === 'night'
  const glass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: night ? '#141c3d' : '#cfe2f5', emissive: night ? '#1d2a5c' : '#bcd6f0', emissiveIntensity: night ? 0.6 : 0.9, roughness: 0.1 }),
    [night]
  )
  const door = 1.6
  return (
    <group>
      {/* floor, rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.065, zc]} receiveShadow material={mat('#7a5c42', { roughness: 0.55 })}>
        <planeGeometry args={[W, D]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx + 1.5, 0.07, zc - 1.5]} receiveShadow material={mat('#3a4466')}>
        <planeGeometry args={[6, 5]} />
      </mesh>
      {/* walls (front wall has the doorway) */}
      <mesh position={[xl + (cx - door - xl) / 2, H / 2, zf]} material={wall}><planeGeometry args={[cx - door - xl, H]} /></mesh>
      <mesh position={[xr - (xr - cx - door) / 2, H / 2, zf]} material={wall}><planeGeometry args={[xr - cx - door, H]} /></mesh>
      <mesh position={[cx, H - 0.35, zf]} material={wall}><planeGeometry args={[door * 2, 0.7]} /></mesh>
      <mesh position={[cx, H / 2, zb]} material={accent}><planeGeometry args={[W, H]} /></mesh>
      <mesh position={[xl, H / 2, zc]} rotation={[0, Math.PI / 2, 0]} material={wall}><planeGeometry args={[D, H]} /></mesh>
      <mesh position={[xr, H / 2, zc]} rotation={[0, Math.PI / 2, 0]} material={wall}><planeGeometry args={[D, H]} /></mesh>
      {/* window band on the right wall */}
      {[-4.2, -1.4, 1.4, 4.2].map((dz) => (
        <mesh key={dz} position={[xr - 0.02, 1.75, zc + dz]} rotation={[0, -Math.PI / 2, 0]} material={glass}>
          <planeGeometry args={[2.4, 1.5]} />
        </mesh>
      ))}
      {/* company sign on the back wall */}
      <Sign p={[cx, 2.2, zb + 0.02]} w={5} h={0.7} lines={['ALLSERV TECHNOLOGIES']} opts={{ w: 1000, h: 140, bg: '#232c4d', fg: '#ffffff', accent: '#d4241f', size: 0.5 }} glow={1.2} />
      {/* whiteboard with sticky notes on the left wall */}
      <group position={[xl + 0.03, 1.55, zc + 1]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={mat('#fbfbfa', { roughness: 0.2 })}><planeGeometry args={[3, 1.3]} /></mesh>
        {['#f2b134', '#5dcaa5', '#ed93b1', '#85b7eb', '#f2b134', '#5dcaa5'].map((col, i) => (
          <mesh key={i} position={[-1.1 + (i % 3) * 0.5, 0.25 - Math.floor(i / 3) * 0.45, 0.01]} material={mat(col)}>
            <planeGeometry args={[0.3, 0.3]} />
          </mesh>
        ))}
        <mesh position={[0.7, 0, 0.01]} material={mat('#2a3550')}><planeGeometry args={[1.1, 0.03]} /></mesh>
        <mesh position={[0.7, 0.2, 0.01]} material={mat('#d4241f')}><planeGeometry args={[0.8, 0.03]} /></mesh>
      </group>
      {/* ceiling light panels */}
      {[[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([dx, dz], i) => (
        <mesh key={i} position={[cx + dx, H - 0.02, zc + dz]} rotation={[Math.PI / 2, 0, 0]} material={mat('#fff6e6', { emissive: '#fff1d6', emissiveIntensity: 2.2 })}>
          <planeGeometry args={[1.6, 0.5]} />
        </mesh>
      ))}
      <pointLight position={[cx + 1, 2.7, zc - 2]} intensity={14} distance={11} decay={1.6} color="#fff1dc" />
      <pointLight position={[cx - 2, 2.7, zc + 3]} intensity={10} distance={10} decay={1.6} color="#fff1dc" />
      {/* desks: Rakesh's desk is at (224.6, -18.2), facing -x */}
      <Desk p={[cx + 1.95, 0.065, -18.2]} seed={7} empty />
      <Chair p={[cx + 2.6, 0.065, -18.2]} />
      <Desk p={[cx + 1.95, 0.065, -20.0]} seed={8} />
      <Desk p={[cx - 2.4, 0.065, -18.2]} seed={9} />
      <Desk p={[cx - 2.4, 0.065, -20.0]} seed={10} />
      <Desk p={[cx - 2.4, 0.065, -14.0]} seed={11} />
      <Plant p={[xl + 0.5, 0.065, zb + 0.5]} s={1.2} />
      <Plant p={[xr - 0.5, 0.065, zb + 0.5]} />
      <Plant p={[xr - 0.5, 0.065, zf - 0.6]} s={0.9} />
      {/* coffee corner */}
      <B p={[xl + 0.4, 0.5, zf - 1.8]} s={[0.7, 0.95, 1.6]} c="#3a3f4f" />
      <B p={[xl + 0.4, 1.12, zf - 1.5]} s={[0.35, 0.3, 0.3]} c="#16181d" />
      <Cyl p={[xl + 0.4, 1.02, zf - 2.1]} r={0.05} h={0.1} c="#ffffff" />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  root                                                               */
/* ------------------------------------------------------------------ */
export default function World({ focusX = 0, focusRef, time = 'night', onPick }) {
  T = TIMES[time] || TIMES.night
  const sun = useRef()
  useFrame(() => {
    if (!sun.current) return
    const fx = focusRef ? focusRef.current : focusX
    sun.current.position.set(fx + T.sun.pos[0], T.sun.pos[1], T.sun.pos[2])
    sun.current.target.position.set(fx, 0, -10)
    sun.current.target.updateMatrixWorld()
  })
  return (
    <>
      <Sky />
      {T.stars && <Stars radius={300} depth={80} count={2500} factor={6} saturation={0} fade speed={0.4} />}
      <fog attach="fog" args={T.fog} />
      <hemisphereLight args={T.hemi} />
      <ambientLight intensity={T.amb[1]} color={T.amb[0]} />
      <directionalLight
        ref={sun}
        position={[60, 40, 30]}
        intensity={T.sun.int}
        color={T.sun.color}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={220}
      />
      <Road />
      <Lamps />
      <Trees />
      <Skyline />
      <College onPick={onPick} />
      {COMPANIES.map((c) => (
        <Company key={c.key} c={c} onPick={onPick} />
      ))}
      <Office />
    </>
  )
}
