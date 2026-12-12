import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

/* Stylized (Pixar-like) avatar of Rakesh, from his reference art:
   sculpted head with defined jaw + nose, neat beard that follows the jaw,
   open smile, thick brows, black rectangular glasses, voluminous curls with
   amber highlights, slim build, red crew-neck tee, smartwatch, black backpack. */

const SKIN = '#b8714a'
const SKIN_SHADE = '#9c5b38'
const LIP = '#8c4a3a'
const HAIR = '#160f0b'
const HAIR_MID = '#3d2414'
const HAIR_TIP = '#8a5223'
const SHIRT = '#b5161c'
const SHIRT_DARK = '#8f1015'
const JEANS = '#34507a'
const JEANS_DARK = '#2a4266'
const SHOE = '#f1efe9'
const SHOE_ACCENT = '#22252c'
const PACK = '#26272d'

const cache = {}
const m = (c, o = {}) => {
  const k = c + JSON.stringify(o)
  if (!cache[k]) cache[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0, ...o })
  return cache[k]
}
const skinMat = () => m(SKIN, { roughness: 0.55, emissive: '#3a1608', emissiveIntensity: 0.18 })

function rng(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/* ------------------------------------------------------------------ */
/*  sculpted head                                                      */
/* ------------------------------------------------------------------ */
const R = 0.142 // head half-height in metres
const g2 = (a, b) => Math.exp(-(a * a) - b * b)

// unit-sphere point -> sculpted head position (metres), face toward +z
function deform(ux, uy, uz) {
  let x = ux * 0.8, y = uy, z = uz * 0.9
  if (uy < 0) {
    const k = Math.pow(-uy, 1.5)
    x *= 1 - 0.36 * k
    z *= 1 - 0.06 * k
  }
  if (uy > 0.2) x *= 1 + 0.05 * (uy - 0.2) // fuller cranium
  const f = Math.max(0, uz)
  const ax = Math.abs(ux)
  z -= 0.07 * Math.pow(f, 5) // flatter face plane
  z += 0.2 * f * f * g2(ux / 0.09, (uy + 0.13) / 0.17) // nose bridge
  z += 0.09 * f * g2(ux / 0.16, (uy + 0.27) / 0.07) // nose tip / nostrils
  z += 0.05 * f * g2((uy - 0.22) / 0.07, ux / 0.6) // brow ridge
  z -= 0.05 * f * g2((ax - 0.34) / 0.13, (uy - 0.08) / 0.09) // eye sockets
  z += 0.045 * f * g2(ux / 0.32, (uy + 0.46) / 0.18) // muzzle
  z += 0.04 * f * g2(ux / 0.22, (uy + 0.82) / 0.12) // chin
  x += Math.sign(ux) * 0.025 * f * g2((ax - 0.6) / 0.15, (uy + 0.02) / 0.15) // cheekbones
  return [x * R, y * R, z * R]
}

// place a feature on the face: position + outward normal
function onFace(ux, uy, out = 0) {
  const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy))
  const p = new THREE.Vector3(...deform(ux, uy, uz))
  const e = 0.01
  const sz = (a, b) => Math.sqrt(Math.max(0, 1 - a * a - b * b))
  const p1 = new THREE.Vector3(...deform(ux + e, uy, sz(ux + e, uy)))
  const p2 = new THREE.Vector3(...deform(ux, uy + e, sz(ux, uy + e)))
  const n = new THREE.Vector3().crossVectors(p1.sub(p), p2.sub(p)).normalize()
  if (n.z < 0) n.negate()
  return { p: p.addScaledVector(n, out), n }
}

// signed fields: > 0 inside the beard / hair region
function beardField(ux, uy, uz) {
  const ax = Math.abs(ux)
  // jaw line: sideburn at the ear, dipping under the cheekbone to the mustache
  const cheek = -0.17 - 0.2 * Math.pow(Math.max(0, 1 - ax / 0.82), 1.2)
  const bound = THREE.MathUtils.lerp(cheek, 0.06, THREE.MathUtils.smoothstep(ax, 0.72, 0.92))
  let d = bound - uy
  // mustache band
  const must = Math.min(0.34 - ax, uy + 0.43, -0.3 - uy) * (uz > 0.5 ? 1 : -1)
  d = Math.max(d, must)
  // open mouth hole
  const mh = 1 - Math.sqrt((ux / 0.2) ** 2 + ((uy + 0.49) / 0.075) ** 2)
  if (uz > 0.4) d = Math.min(d, -mh * 0.12)
  // not on the back of the head / above the ears
  d = Math.min(d, uz + 0.3, 0.12 - uy)
  return d
}
function hairField(ux, uy, uz) {
  const hl = uz > 0 ? 0.16 + 0.38 * uz * uz : 0.16 + 0.5 * uz
  return uy - hl
}
const hairMask = (a, b, c) => hairField(a, b, c) > 0

function useHeadGeos() {
  return useMemo(() => {
    const base = new THREE.SphereGeometry(1, 96, 72)
    const unit = base.attributes.position.array.slice()
    const pos = base.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = deform(unit[i * 3], unit[i * 3 + 1], unit[i * 3 + 2])
      pos.setXYZ(i, x, y, z)
    }
    base.computeVertexNormals()
    const normals = base.attributes.normal.array

    const shell = (mask, off, soft, jitter = 0) => {
      const g = base.clone()
      const p = g.attributes.position
      const keep = new Uint8Array(p.count)
      const r = rng(5)
      for (let i = 0; i < p.count; i++) {
        const d = mask(unit[i * 3], unit[i * 3 + 1], unit[i * 3 + 2])
        keep[i] = d > -soft * 2 ? 1 : 0
        const tt = THREE.MathUtils.smoothstep(d, -soft, soft)
        const o = THREE.MathUtils.lerp(-0.004, off * (1 + (jitter ? (r() - 0.5) * jitter : 0)), tt)
        p.setXYZ(i, p.getX(i) + normals[i * 3] * o, p.getY(i) + normals[i * 3 + 1] * o, p.getZ(i) + normals[i * 3 + 2] * o)
      }
      const idx = g.index.array
      const out = []
      for (let i = 0; i < idx.length; i += 3) {
        if (keep[idx[i]] || keep[idx[i + 1]] || keep[idx[i + 2]]) out.push(idx[i], idx[i + 1], idx[i + 2])
      }
      g.setIndex(out)
      g.computeVertexNormals()
      return g
    }
    return {
      head: base,
      beard: shell(beardField, 0.0062, 0.03, 0.45),
    }
  }, [])
}

/* hair: one sculpted curly mass (bumpy shell with highlighted curl tops)
   plus small ringlets along the hairline and silhouette */
function hairVolume(uy, uz) {
  const top = Math.max(0, uy)
  return 0.07 + 0.3 * Math.pow(top, 1.1) + (uz < 0 ? 0.05 * Math.max(0, uy + 0.3) : 0)
}

function useHairGeo() {
  return useMemo(() => {
    const r = rng(23)
    // curl centres scattered over the hair region
    const centres = []
    let n = 0
    while (centres.length < 700 && n < 40000) {
      n++
      const u = r() * Math.PI * 2
      const yy = r() * 2 - 1
      const rr = Math.sqrt(1 - yy * yy)
      const c = [rr * Math.cos(u), yy, rr * Math.sin(u)]
      if (hairField(c[0], c[1], c[2]) < -0.06) continue
      centres.push({ c, rad: 0.075 + r() * 0.06, h: 0.6 + r() * 0.6, tip: r() })
    }
    const g = new THREE.SphereGeometry(1, 180, 140)
    const pos = g.attributes.position
    const unit = pos.array.slice()
    const col = new Float32Array(pos.count * 3)
    const cDark = new THREE.Color(HAIR), cMid = new THREE.Color(HAIR_MID), cTip = new THREE.Color(HAIR_TIP)
    const tmp = new THREE.Color()
    const keep = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const ux = unit[i * 3], uy = unit[i * 3 + 1], uz = unit[i * 3 + 2]
      const d = hairField(ux, uy, uz)
      keep[i] = d > -0.07 ? 1 : 0
      // curl bumps
      let bump = 0, tipv = 0
      for (const k of centres) {
        const dx = ux - k.c[0], dy = uy - k.c[1], dz = uz - k.c[2]
        const dd = dx * dx + dy * dy + dz * dz
        if (dd > k.rad * k.rad) continue
        const f = 1 - Math.sqrt(dd) / k.rad
        const v = f * f * (3 - 2 * f) * k.h
        if (v > bump) { bump = v; tipv = k.tip }
      }
      const edge = THREE.MathUtils.smoothstep(d, -0.05, 0.05)
      const vol = THREE.MathUtils.lerp(-0.02, hairVolume(uy, uz) + bump * 0.075, edge)
      const [x, y, z] = deform(ux, uy, uz)
      const len = Math.hypot(x, y, z)
      const k2 = 1 + (vol * R) / len
      pos.setXYZ(i, x * k2, y * k2, z * k2)
      // colour: dark in the crevices, warm on curl tops, amber on a few
      const hi = Math.min(1, bump)
      tmp.copy(cDark).lerp(tipv > 0.82 && uy > 0.25 ? cTip : cMid, hi * hi * 0.9)
      col.set([tmp.r, tmp.g, tmp.b], i * 3)
    }
    const idx = g.index.array
    const out = []
    for (let i = 0; i < idx.length; i += 3) if (keep[idx[i]] && keep[idx[i + 1]] && keep[idx[i + 2]]) out.push(idx[i], idx[i + 1], idx[i + 2])
    g.setIndex(out)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }, [])
}

function Ringlets() {
  const ref = useRef()
  const list = useMemo(() => {
    const r = rng(31)
    const a = []
    let n = 0
    while (a.length < 260 && n < 50000) {
      n++
      const u = r() * Math.PI * 2
      const yy = r() * 2 - 1
      const rr = Math.sqrt(1 - yy * yy)
      const ux = rr * Math.cos(u), uy = yy, uz = rr * Math.sin(u)
      const d = hairField(ux, uy, uz)
      // along the hairline and around the outer silhouette
      const nearLine = d > -0.01 && d < 0.09
      const sil = d > 0 && Math.abs(uz) < 0.45 && uy > 0.2
      if (!nearLine && !(sil && r() < 0.35)) continue
      const [x, y, z] = deform(ux, uy, uz)
      const len = Math.hypot(x, y, z)
      const vol = hairVolume(uy, uz) * (nearLine ? 0.55 : 1.05)
      const k = 1 + (vol * R) / len
      a.push({ p: [x * k, y * k - (nearLine && uz > 0.5 ? 0.006 : 0), z * k], s: 0.0105 + r() * 0.006, rot: [r() * 6, r() * 6, r() * 6], c: r() < 0.75 ? HAIR : HAIR_MID })
    }
    return a
  }, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    list.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(...it.rot)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
      ref.current.setColorAt(i, c.set(it.c))
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
  }, [list])
  return (
    <instancedMesh ref={ref} args={[null, null, list.length]} castShadow>
      <torusGeometry args={[0.8, 0.36, 8, 18]} />
      <meshStandardMaterial roughness={0.5} />
    </instancedMesh>
  )
}

function Curls() {
  const g = useHairGeo()
  return (
    <>
      <mesh geometry={g} castShadow>
        <meshStandardMaterial vertexColors roughness={0.55} />
      </mesh>
      <Ringlets />
    </>
  )
}

/* aligns a child group to a face normal */
function FacePart({ ux, uy, out = 0, children, tilt = 0 }) {
  const { p, n } = useMemo(() => onFace(ux, uy, out), [ux, uy, out])
  const q = useMemo(() => {
    const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
    if (tilt) qq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt))
    return qq
  }, [n, tilt])
  return (
    <group position={p} quaternion={q}>
      {children}
    </group>
  )
}

function Eye({ side, wink }) {
  return (
    <FacePart ux={side * 0.34} uy={0.075} out={-0.008}>
      {wink ? (
        <mesh position={[0, 0, 0.012]} rotation={[0, 0, Math.PI]} material={m('#1a0f0a')}>
          <torusGeometry args={[0.014, 0.0035, 6, 16, Math.PI]} />
        </mesh>
      ) : (
        <>
          <mesh scale={[1.2, 0.82, 0.7]} material={m('#f6f1ea', { roughness: 0.25 })}>
            <sphereGeometry args={[0.0175, 20, 16]} />
          </mesh>
          <mesh position={[side * -0.002, -0.0012, 0.0105]} scale={[1, 1, 0.45]} material={m('#5a3216', { roughness: 0.2 })}>
            <sphereGeometry args={[0.0098, 18, 14]} />
          </mesh>
          <mesh position={[side * -0.002, -0.0012, 0.0142]} scale={[1, 1, 0.4]} material={m('#0a0605')}>
            <sphereGeometry args={[0.0052, 14, 10]} />
          </mesh>
          <mesh position={[side * -0.002 + 0.003, 0.0025, 0.0158]} material={m('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 })}>
            <sphereGeometry args={[0.0022, 8, 6]} />
          </mesh>
          {/* upper lid line + smile squint lower lid */}
          <mesh position={[0, 0.002, 0.009]} scale={[1.25, 1, 1]} material={m('#24130c')}>
            <torusGeometry args={[0.0165, 0.0026, 6, 20, Math.PI]} />
          </mesh>
          <mesh position={[0, -0.009, 0.01]} rotation={[0, 0, Math.PI]} scale={[1.1, 0.45, 1]} material={skinMat()}>
            <torusGeometry args={[0.016, 0.004, 6, 16, Math.PI]} />
          </mesh>
        </>
      )}
    </FacePart>
  )
}

function Brow({ side, raise = 0 }) {
  const geo = useMemo(() => {
    const pts = [
      [0.11, 0.255 + raise], [0.24, 0.305 + raise], [0.4, 0.315 + raise], [0.55, 0.275 + raise],
    ].map(([ux, uy]) => onFace(side * ux, uy, 0.004).p)
    const curve = new THREE.CatmullRomCurve3(pts)
    const g = new THREE.TubeGeometry(curve, 20, 0.0072, 8, false)
    // thicker toward the inner end
    const p = g.attributes.position
    return g
  }, [side, raise])
  return (
    <mesh geometry={geo} material={m(HAIR, { roughness: 0.8 })} scale={[1, 1, 1]} />
  )
}

function Mouth() {
  // open smile: D shape, flat-ish top, round bottom
  const { mouth, teeth, lip } = useMemo(() => {
    const w = 0.036, h = 0.022
    const s = new THREE.Shape()
    s.moveTo(-w, 0.004)
    s.quadraticCurveTo(0, -0.002, w, 0.004)
    s.quadraticCurveTo(w * 0.8, -h, 0, -h)
    s.quadraticCurveTo(-w * 0.8, -h, -w, 0.004)
    const t = new THREE.Shape()
    t.moveTo(-w * 0.86, 0.002)
    t.quadraticCurveTo(0, -0.003, w * 0.86, 0.002)
    t.lineTo(w * 0.7, -0.0075)
    t.quadraticCurveTo(0, -0.011, -w * 0.7, -0.0075)
    t.lineTo(-w * 0.86, 0.002)
    const l = new THREE.Shape()
    l.moveTo(-w * 0.75, -h * 0.85)
    l.quadraticCurveTo(0, -h * 1.45, w * 0.75, -h * 0.85)
    l.quadraticCurveTo(0, -h * 1.15, -w * 0.75, -h * 0.85)
    return { mouth: new THREE.ShapeGeometry(s, 16), teeth: new THREE.ShapeGeometry(t, 16), lip: new THREE.ShapeGeometry(l, 16) }
  }, [])
  return (
    <FacePart ux={0} uy={-0.45} out={0.006}>
      <group rotation={[-0.12, 0, 0]}>
        <mesh geometry={mouth} material={m('#3b1210', { side: THREE.DoubleSide })} />
        <mesh geometry={teeth} position={[0, 0, 0.0008]} material={m('#fbf7ef', { roughness: 0.3, side: THREE.DoubleSide })} />
        <mesh position={[0, -0.016, 0.0006]} scale={[1, 0.5, 1]} material={m('#a8463f', { side: THREE.DoubleSide })}>
          <circleGeometry args={[0.016, 16]} />
        </mesh>
        <mesh geometry={lip} position={[0, 0, 0.001]} material={m(LIP, { side: THREE.DoubleSide })} />
      </group>
    </FacePart>
  )
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2)
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  s.lineTo(w / 2, h / 2 - r)
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
  s.lineTo(-w / 2 + r, h / 2)
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  s.lineTo(-w / 2, -h / 2 + r)
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  return s
}

function Glasses() {
  const geo = useMemo(() => {
    const W = 0.054, H = 0.036, T = 0.0042
    const outer = roundedRectShape(W + T * 2, H + T * 2, 0.008)
    outer.holes.push(roundedRectShape(W, H, 0.005))
    return new THREE.ExtrudeGeometry(outer, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.001, bevelSegments: 2 })
  }, [])
  const black = m('#0a0a0c', { roughness: 0.25, metalness: 0.1 })
  const lens = m('#c7d6e6', { transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2 })
  const eyeL = onFace(-0.34, 0.08, 0.026)
  const eyeR = onFace(0.34, 0.08, 0.026)
  const z = Math.max(eyeL.p.z, eyeR.p.z)
  const y = eyeL.p.y
  const side = deform(0.98, 0.1, 0.18)
  return (
    <group>
      {[eyeL, eyeR].map((e, i) => (
        <group key={i} position={[e.p.x * 1.02, y, z - (i ? 0.002 : 0.002)]} rotation={[0, (i ? 1 : -1) * 0.18, 0]}>
          <mesh geometry={geo} material={black} position={[0, 0, -0.0025]} />
          <mesh material={lens}>
            <planeGeometry args={[0.054, 0.036]} />
          </mesh>
        </group>
      ))}
      {/* bridge */}
      <mesh position={[0, y + 0.006, z + 0.002]} material={black}>
        <boxGeometry args={[0.024, 0.0055, 0.006]} />
      </mesh>
      {/* temples: from the outer frame corner back to the ear */}
      {[eyeL, eyeR].map((e, i) => {
        const s2 = i ? 1 : -1
        const a3 = new THREE.Vector3(e.p.x * 1.02 + s2 * 0.031, y + 0.008, z - 0.008)
        const b3 = new THREE.Vector3(s2 * 0.108, y + 0.004, -0.012)
        const mid = a3.clone().add(b3).multiplyScalar(0.5)
        const len = a3.distanceTo(b3)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b3.clone().sub(a3).normalize())
        return (
          <mesh key={'t' + i} position={mid} quaternion={q} material={black}>
            <boxGeometry args={[0.005, 0.007, len]} />
          </mesh>
        )
      })}
    </group>
  )
}

function Head({ wink }) {
  const g = useHeadGeos()
  const skin = skinMat()
  return (
    <group>
      <mesh geometry={g.head} material={skin} castShadow />
      <mesh geometry={g.beard} material={m('#1f1511', { roughness: 0.95 })} castShadow />
      {/* ears */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.113, -0.005, -0.006]} rotation={[0, s * 0.35, s * -0.08]}>
          <mesh scale={[0.35, 1, 0.75]} material={skin} castShadow>
            <sphereGeometry args={[0.03, 16, 12]} />
          </mesh>
          <mesh position={[s * 0.004, 0, 0.004]} scale={[0.2, 0.7, 0.5]} material={m(SKIN_SHADE)}>
            <sphereGeometry args={[0.03, 12, 10]} />
          </mesh>
        </group>
      ))}
      <Eye side={-1} wink={wink} />
      <Eye side={1} />
      <Brow side={-1} raise={wink ? -0.03 : 0} />
      <Brow side={1} raise={0.015} />
      <Mouth />
      <Glasses />
      <Curls />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  body                                                               */
/* ------------------------------------------------------------------ */
function Seg({ p, rTop, rBot, h, c, mat, seg = 16 }) {
  return (
    <mesh position={p} castShadow material={mat || m(c)}>
      <cylinderGeometry args={[rTop, rBot, h, seg]} />
    </mesh>
  )
}
function Ball({ p, r, c, mat, s }) {
  return (
    <mesh position={p} scale={s} castShadow material={mat || m(c)}>
      <sphereGeometry args={[r, 18, 14]} />
    </mesh>
  )
}

function useTorsoGeo() {
  return useMemo(() => {
    const pts = [
      [0.142, -0.05], [0.146, 0.0], [0.14, 0.1], [0.145, 0.2], [0.155, 0.3], [0.158, 0.37], [0.152, 0.42], [0.135, 0.465], [0.1, 0.49], [0.06, 0.5],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    const g = new THREE.LatheGeometry(pts, 40)
    g.scale(1.3, 1, 0.66)
    g.computeVertexNormals()
    return g
  }, [])
}

function Hand({ side, point, mat }) {
  return (
    <group>
      <Ball p={[0, -0.035, 0.004]} r={0.036} s={[0.8, 1.05, 0.55]} mat={mat} />
      {/* curled fingers */}
      <Ball p={[side * -0.004, -0.068, 0.012]} r={0.026} s={[1.05, 0.8, 0.85]} mat={mat} />
      {/* thumb */}
      <mesh position={[side * -0.024, -0.045, 0.018]} rotation={[0.5, 0, side * 0.5]} castShadow material={mat}>
        <capsuleGeometry args={[0.009, 0.026, 6, 10]} />
      </mesh>
      {point && (
        <mesh position={[side * 0.006, -0.105, 0.018]} castShadow material={mat}>
          <capsuleGeometry args={[0.0095, 0.048, 6, 10]} />
        </mesh>
      )}
    </group>
  )
}

function Watch() {
  return (
    <group position={[0, -0.215, 0]}>
      <mesh rotation={[0, 0, 0]} material={m('#151519', { roughness: 0.5 })}>
        <cylinderGeometry args={[0.033, 0.033, 0.018, 20, 1, true]} />
      </mesh>
      <RoundedBox args={[0.03, 0.034, 0.012]} radius={0.005} position={[0, 0, 0.033]} material={m('#0d0d10', { roughness: 0.2, metalness: 0.5 })} />
      <mesh position={[0, 0, 0.0395]} material={m('#1b2a3a', { emissive: '#3b6ea8', emissiveIntensity: 0.25, roughness: 0.1 })}>
        <planeGeometry args={[0.024, 0.028]} />
      </mesh>
    </group>
  )
}

function Arm({ side, sRef, eRef, point, holdDegree, watch }) {
  const skin = skinMat()
  return (
    <group ref={sRef} position={[side * 0.2, 1.39, -0.005]}>
      <Ball p={[side * -0.016, -0.025, 0]} r={0.05} c={SHIRT} />
      {/* short sleeve, slight flare */}
      <Seg p={[side * 0.0, -0.085, 0]} rTop={0.051} rBot={0.058} h={0.12} c={SHIRT} />
      <mesh position={[side * 0.004, -0.14, 0]} rotation={[Math.PI / 2, 0, 0]} material={m(SHIRT_DARK)}>
        <torusGeometry args={[0.057, 0.005, 6, 20]} />
      </mesh>
      <Seg p={[0, -0.17, 0]} rTop={0.05} rBot={0.041} h={0.17} mat={skin} />
      <group ref={eRef} position={[0, -0.265, 0]}>
        <Ball p={[0, 0, 0]} r={0.041} mat={skin} />
        <Seg p={[0, -0.115, 0.002]} rTop={0.04} rBot={0.031} h={0.23} mat={skin} />
        {watch && <Watch />}
        <group position={[0, -0.235, 0.004]}>
          <Hand side={side} point={point} mat={skin} />
          {holdDegree && (
            <group position={[0, -0.07, 0.03]} rotation={[0, 0, 0.25]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={m('#f4ecd8')}>
                <cylinderGeometry args={[0.025, 0.025, 0.24, 18]} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} material={m(SHIRT)}>
                <cylinderGeometry args={[0.028, 0.028, 0.03, 18]} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  )
}

function Shoe() {
  return (
    <group position={[0, -0.415, 0.035]}>
      <RoundedBox args={[0.1, 0.075, 0.25]} radius={0.032} position={[0, 0.03, 0]} material={m(SHOE, { roughness: 0.6 })} castShadow />
      <RoundedBox args={[0.106, 0.026, 0.262]} radius={0.01} position={[0, -0.002, 0.002]} material={m('#d9d4c8')} />
      <mesh position={[0.051, 0.035, -0.02]} rotation={[0, Math.PI / 2, 0.15]} material={m(SHOE_ACCENT)}>
        <planeGeometry args={[0.12, 0.018]} />
      </mesh>
      <mesh position={[-0.051, 0.035, -0.02]} rotation={[0, -Math.PI / 2, -0.15]} material={m(SHOE_ACCENT)}>
        <planeGeometry args={[0.12, 0.018]} />
      </mesh>
    </group>
  )
}

function Leg({ side, hRef, kRef }) {
  return (
    <group ref={hRef} position={[side * 0.085, 0.9, 0]}>
      <Ball p={[0, 0, 0]} r={0.088} c={JEANS} />
      <Seg p={[0, -0.21, 0]} rTop={0.086} rBot={0.064} h={0.42} c={JEANS} />
      <group ref={kRef} position={[0, -0.42, 0]}>
        <Ball p={[0, 0, 0]} r={0.06} c={JEANS} />
        <Seg p={[0, -0.19, 0]} rTop={0.058} rBot={0.052} h={0.38} c={JEANS} />
        <Seg p={[0, -0.37, 0]} rTop={0.055} rBot={0.056} h={0.03} c={JEANS_DARK} />
        <Shoe />
      </group>
    </group>
  )
}

function Backpack() {
  const strapGeo = useMemo(
    () =>
      [-1, 1].map((s) => {
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.085, 1.38, -0.13),
          new THREE.Vector3(s * 0.1, 1.43, -0.04),
          new THREE.Vector3(s * 0.11, 1.4, 0.07),
          new THREE.Vector3(s * 0.12, 1.28, 0.112),
          new THREE.Vector3(s * 0.135, 1.12, 0.1),
          new THREE.Vector3(s * 0.15, 1.02, 0.03),
          new THREE.Vector3(s * 0.13, 1.0, -0.12),
        ])
        const g = new THREE.TubeGeometry(c, 40, 0.012, 6, false)
        g.scale(1, 1, 1)
        return g
      }),
    []
  )
  const pack = m(PACK, { roughness: 0.85 })
  return (
    <group>
      <RoundedBox args={[0.3, 0.4, 0.15]} radius={0.05} smoothness={4} position={[0, 1.18, -0.19]} material={pack} castShadow />
      <RoundedBox args={[0.22, 0.17, 0.06]} radius={0.025} smoothness={3} position={[0, 1.09, -0.27]} material={m('#2e3036', { roughness: 0.85 })} castShadow />
      <mesh position={[0, 1.165, -0.302]} material={m('#16171b')}>
        <boxGeometry args={[0.18, 0.006, 0.004]} />
      </mesh>
      <mesh position={[0, 1.395, -0.17]} rotation={[0, 0, 0]} material={pack}>
        <torusGeometry args={[0.03, 0.007, 6, 12, Math.PI]} />
      </mesh>
      {strapGeo.map((g, i) => (
        <mesh key={i} geometry={g} material={m('#1c1d22', { roughness: 0.8 })} castShadow />
      ))}
    </group>
  )
}

function GradCap() {
  return (
    <group position={[0, 0.17, 0.0]} rotation={[-0.15, 0.2, 0.06]}>
      <mesh castShadow material={m('#121216')}>
        <cylinderGeometry args={[0.115, 0.125, 0.07, 24]} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[0, Math.PI / 4, 0]} castShadow material={m('#121216')}>
        <boxGeometry args={[0.34, 0.016, 0.34]} />
      </mesh>
      <mesh position={[0, 0.056, 0]} material={m('#f2b134')}>
        <sphereGeometry args={[0.011, 10, 8]} />
      </mesh>
      <mesh position={[0.16, -0.01, 0.07]} material={m('#f2b134')}>
        <capsuleGeometry args={[0.008, 0.08, 4, 8]} />
      </mesh>
    </group>
  )
}

export default function Avatar({ pose = 'idle', speed = 1, backpack = true, ...props }) {
  const body = useRef()
  const head = useRef()
  const sL = useRef(), sR = useRef(), eL = useRef(), eR = useRef()
  const hL = useRef(), hR = useRef(), kL = useRef(), kR = useRef()
  const t0 = useRef(Math.random() * 10)
  const torso = useTorsoGeo()

  useFrame((state) => {
    const t = state.clock.elapsedTime * speed + t0.current
    const walking = pose === 'walk' || pose === 'grad-walk'
    const w = walking ? t * 6.2 : 0
    const s = Math.sin(w)
    const breathe = Math.sin(t * 1.6) * 0.006

    body.current.position.y = walking ? Math.abs(Math.cos(w)) * 0.03 - 0.012 : breathe
    body.current.rotation.y = walking ? s * 0.07 : 0
    body.current.rotation.x = walking ? 0.04 : 0
    head.current.rotation.y = walking ? -s * 0.05 : Math.sin(t * 0.5) * 0.07
    head.current.rotation.x = walking ? -0.03 : -0.02
    head.current.rotation.z = pose === 'idle' ? 0.06 : 0

    hL.current.rotation.x = walking ? s * 0.5 : 0
    hR.current.rotation.x = walking ? -s * 0.5 : 0
    hL.current.rotation.z = walking ? 0 : -0.03
    hR.current.rotation.z = walking ? 0 : 0.03
    kL.current.rotation.x = walking ? Math.max(0, -Math.cos(w)) * 0.85 : 0
    kR.current.rotation.x = walking ? Math.max(0, Math.cos(w)) * 0.85 : 0

    sL.current.rotation.set(walking ? -s * 0.45 : 0.05, 0, -0.14)
    eL.current.rotation.x = walking ? -0.35 - Math.max(0, s) * 0.3 : -0.15
    if (pose === 'point') {
      sR.current.rotation.set(-1.3, 0.3, -0.1)
      eR.current.rotation.x = -0.3
    } else if (pose === 'grad' || pose === 'grad-walk') {
      sR.current.rotation.set(-0.25 + Math.sin(t * 2) * 0.05, 0, 2.55)
      eR.current.rotation.x = -0.5
      if (pose === 'grad') sL.current.rotation.set(0.05, 0, -0.25)
    } else {
      sR.current.rotation.set(walking ? s * 0.45 : 0.05, 0, 0.14)
      eR.current.rotation.x = walking ? -0.35 - Math.max(0, -s) * 0.3 : -0.15
    }
  })

  const grad = pose === 'grad' || pose === 'grad-walk'
  return (
    <group {...props}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} material={m('#000', { transparent: true, opacity: 0.32, depthWrite: false })}>
        <circleGeometry args={[0.3, 24]} />
      </mesh>
      <group ref={body}>
        <Leg side={-1} hRef={hL} kRef={kL} />
        <Leg side={1} hRef={hR} kRef={kR} />
        {/* hips */}
        <mesh position={[0, 0.93, 0]} scale={[1, 1, 0.72]} castShadow material={m(JEANS)}><cylinderGeometry args={[0.17, 0.165, 0.12, 28]} /></mesh>
        {/* tee */}
        <mesh geometry={torso} position={[0, 0.94, 0]} material={m(SHIRT, { roughness: 0.8 })} castShadow />
        {/* folds */}
        <mesh position={[0.05, 1.12, 0.093]} rotation={[0, 0, 0.55]} material={m(SHIRT_DARK)}>
          <planeGeometry args={[0.13, 0.008]} />
        </mesh>
        <mesh position={[-0.06, 1.05, 0.091]} rotation={[0, 0, -0.4]} material={m(SHIRT_DARK)}>
          <planeGeometry args={[0.1, 0.007]} />
        </mesh>
        {/* neck + crew collar */}
        <Seg p={[0, 1.455, 0.005]} rTop={0.055} rBot={0.062} h={0.1} mat={skinMat()} />
        <mesh position={[0, 1.43, 0.008]} rotation={[Math.PI / 2 - 0.12, 0, 0]} scale={[1.1, 0.95, 1]} material={m(SHIRT_DARK)}>
          <torusGeometry args={[0.06, 0.011, 8, 28]} />
        </mesh>
        <Arm side={-1} sRef={sL} eRef={eL} watch />
        <Arm side={1} sRef={sR} eRef={eR} point={pose === 'point'} holdDegree={grad} />
        {backpack && <Backpack />}
        <group ref={head} position={[0, 1.615, 0.018]} scale={1.1}>
          <Head wink={pose === 'point'} />
          {grad && <GradCap />}
        </group>
      </group>
    </group>
  )
}
