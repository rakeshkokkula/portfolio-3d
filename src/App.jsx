import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useProgress } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, SMAA } from '@react-three/postprocessing'
import * as THREE from 'three'
import World, { TIMES } from './World'
import Avatar from './Avatar'
import Character from './Character'
import { PROFILE, COLLEGE, COMPANIES } from './data'
import { KEYS, JUMPS, sample, tToS, sToT, TOTAL } from './story'
import Resume from './Resume'

// the story owns the scroll position; don't let the browser restore an old one
if (typeof history !== 'undefined') history.scrollRestoration = 'manual'

const co = Object.fromEntries(COMPANIES.map((c) => [c.key, c]))
const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

// developer-only features (screenshot shots, ?still, ?clean, window.__ hooks)
const DEV = import.meta.env.DEV

/* fixed camera shots, used only for screenshots: ?shot=1..12 (dev only) */
const SHOTS = !DEV ? {} : {
  1: { cam: [0.6, 1.45, -1.6], look: [-1.1, 1.25, -6], av: { p: [0, 0.16, -6], r: 0.25, pose: 'point' }, focus: 0, ui: 'intro' },
  7: { cam: [0, 1.65, -5.3], look: [0, 1.63, -6], av: { p: [0, 0.0, -6], r: 0, pose: 'idle' }, focus: 0, ui: 'none' },
  9: { cam: [0.4, 1.64, -5.4], look: [0, 1.61, -6], av: { p: [0, 0.0, -6], r: 0, pose: 'idle' }, focus: 0, ui: 'none' },
  11: { cam: [0.5, 1.45, -3.6], look: [0, 1.3, -6], av: { p: [0, 0.16, -6], r: 0.15, pose: 'grad' }, focus: 0, ui: 'none' },
  12: { cam: [0.5, 1.45, -3.6], look: [0, 1.3, -6], av: { p: [0, 0.16, -6], r: 0.15, pose: 'idle' }, focus: 0, ui: 'none' },
  10: { cam: [223.2, 1.05, -17.1], look: [224.15, 0.72, -18.25], av: { p: [224.6, 0.065, -18.2], r: -Math.PI / 2, pose: 'typing' }, focus: 222, ui: 'none' },
  8: { cam: [0.9, 1.15, -2.7], look: [0, 0.98, -6], av: { p: [0, 0.16, -6], r: 0.2, pose: 'idle' }, focus: 0, ui: 'none' },
  2: { cam: [24, 3.2, 4.5], look: [40, 3, -12], av: { p: [33, 0.16, -6], r: Math.PI / 2, pose: 'walk' }, focus: 40, ui: 'college' },
  3: { cam: [42.2, 1.5, 0.8], look: [40, 3.3, -9], av: { p: [40.3, 0.16, -6.4], r: 0.2, pose: 'grad-walk' }, focus: 40, ui: 'grad' },
  4: { cam: [104, 3.5, 26], look: [133, 9, -15], av: { p: [121, 0.16, -6], r: Math.PI / 2, pose: 'walk' }, focus: 130, ui: 'musquare' },
  5: { cam: [174, 6, 64], look: [219, 27, -16], av: { p: [206, 0.16, -6], r: 1.1, pose: 'idle' }, focus: 222, ui: 'allserv-tech' },
  6: { cam: [70, 90, 95], look: [128, 0, -14], av: { p: [33, 0.16, -6], r: Math.PI / 2, pose: 'walk' }, focus: 120, ui: 'free' },
}

/* ------------------------------------------------------------------ */
/*  cards                                                              */
/* ------------------------------------------------------------------ */
// timeline: each dot is a chapter (start year + name), matching its card
const CHAPTERS = [
  { year: '2016', name: 'MRCET', jump: 'college' },
  { year: '2019', name: 'Graduated', jump: 'grad' },
  { year: '2020', name: 'Oneteksol', jump: 'oneteksol' },
  { year: '2020', name: 'Musquare', jump: 'musquare' },
  { year: '2023', name: 'AllServ', jump: 'allserv-events' },
  { year: '2026', name: 'Now', jump: 'allserv-tech' },
]
const company = (k, i, idx) => ({ ...co[k], idx, kicker: i === 4 ? 'Now' : `Company ${i} of 4`, title: co[k].name })
const UI = {
  intro: { idx: -1 },
  walk: { idx: -1, keepIdx: true },
  college: { year: '2016', idx: 0, kicker: 'Joined', title: COLLEGE.name, role: COLLEGE.degree, dates: '2016' },
  years: { year: '2016–19', idx: 0, kicker: 'Studying', title: 'B.Tech · ECE', role: 'Electronics and Communications Engineering', dates: '2016 – 2019' },
  grad: { year: '2019', idx: 1, kicker: 'Graduated', title: 'B.Tech · ECE', role: COLLEGE.name, dates: '2016 – 2019' },
  oneteksol: company('oneteksol', 1, 2),
  musquare: company('musquare', 2, 3),
  'allserv-events': company('allserv-events', 3, 4),
  'allserv-tech': company('allserv-tech', 4, 5),
  office: company('allserv-tech', 4, 5),
  desk: { year: 'Now', idx: 5, kicker: 'Right now', title: 'At my desk', role: 'Senior Developer · Technical Lead, AllServ Technologies', dates: 'Aug 2026 – Present', points: co['allserv-tech'].points },
  contact: { idx: 5, contact: true },
  none: { idx: -1 },
}
const PICK_UI = { college: 'college', oneteksol: 'oneteksol', musquare: 'musquare', 'allserv-events': 'allserv-events', 'allserv-tech': 'allserv-tech' }

/* ------------------------------------------------------------------ */
/*  scroll                                                             */
/* ------------------------------------------------------------------ */
// the story occupies the .scroller element; the resume section scrolls after it
const maxScroll = () => {
  const el = document.querySelector('.scroller')
  const h = el ? el.offsetHeight : document.documentElement.scrollHeight
  return Math.max(1, h - window.innerHeight)
}
// jump: an instant cut (with a short fade) instead of walking there
const scrollToT = (t, jump = true) => {
  if (jump) window.dispatchEvent(new Event('rk-jump'))
  window.scrollTo({ top: t * maxScroll(), behavior: jump ? 'instant' : 'smooth' })
}

function useScrollProgress(enabled, still) {
  const target = useRef(still ?? 0)
  useEffect(() => {
    if (!enabled || still !== undefined) return
    const on = () => (target.current = Math.min(1, window.scrollY / maxScroll()))
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
    }
  }, [enabled])
  return target
}

/* ------------------------------------------------------------------ */
/*  3D: the story (avatar + camera driven by scroll)                    */
/* ------------------------------------------------------------------ */
// if the character model can't load, show the hand-built avatar instead
class ModelBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e) {
    console.warn('Character model failed, using built-in avatar:', e.message)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Hero({ pose, speedRef, ...props }) {
  return (
    <ModelBoundary fallback={<Avatar pose={pose} {...props} />}>
      <Suspense fallback={null}>
        <Character pose={pose} speedRef={speedRef} {...props} />
      </Suspense>
    </ModelBoundary>
  )
}

const angleLerp = (a, b, k) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * k
}

const WALK_MAX = 3.4 // m/s while scrolling normally

function Story({ progress, free, onUi, focusRef, avatarRef, flyRef }) {
  const { camera, size } = useThree()
  const group = useRef()
  const cur = useRef(progress.current)
  const dist = useRef(tToS(progress.current))
  const vel = useRef(0)
  const movingRef = useRef(false)
  const snap = useRef(new URLSearchParams(location.search).has('at') ? 40 : 0)
  useEffect(() => {
    const on = () => (snap.current = 6) // timeline / building jump: cut straight there
    window.addEventListener('rk-jump', on)
    return () => window.removeEventListener('rk-jump', on)
  }, [])
  const s = useMemo(() => ({ cam: [0, 0, 0], look: [0, 0, 0] }), [])
  const [pose, setPose] = useState('point')
  const poseRef = useRef('point')
  const uiRef = useRef('')
  const speedRef = useRef(1)
  const head = useRef(0.25)
  const camPos = useRef(new THREE.Vector3(0.7, 1.5, -1.6))
  const camLook = useRef(new THREE.Vector3(-1.1, 1.3, -6))
  const prev = useRef(new THREE.Vector3(0, 0, -6))
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const tmp2 = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const dtS = Math.min(dtRaw, 0.5) // smoothing stays time-based even at low frame rates
    // follow the scroll at a walking pace: ease velocity toward the target
    // along the story path instead of copying every scroll jump
    const goal = tToS(progress.current)
    if (snap.current > 0) {
      // opened with ?at=: jump straight there
      snap.current--
      dist.current = goal
      vel.current = 0
    } else if (!free) {
      const gap = goal - dist.current
      // walking pace only while he walks; pauses and camera moves follow the scroll quickly
      const vmax = movingRef.current ? WALK_MAX + Math.max(0, Math.abs(gap) - 35) * 1.1 : 40
      // critically damped (rate = 4x gain): eases in and stops without walking back
      const gain = movingRef.current ? 1.6 : 4
      const want = THREE.MathUtils.clamp(gap * gain, -vmax, vmax)
      vel.current += (want - vel.current) * (1 - Math.exp(-dtS * gain * 4))
      dist.current = THREE.MathUtils.clamp(dist.current + vel.current * dtS, 0, TOTAL)
    }
    cur.current = sToT(dist.current)
    const st = sample(cur.current, s)
    movingRef.current = st.moving
    const g = group.current
    // ground height: sidewalk 0.16, campus lawn lower
    const y = THREE.MathUtils.lerp(0.04, 0.16, THREE.MathUtils.smoothstep(st.z, -8.2, -7.4))
    tmp.set(st.x, y, st.z)
    const step = tmp.distanceTo(prev.current)
    const speed = step / Math.max(dtS, 1e-4)
    const moving = st.moving && speed > 0.2
    if (moving) {
      const dir = Math.atan2(tmp.x - prev.current.x, tmp.z - prev.current.z)
      head.current = angleLerp(head.current, dir, 1 - Math.exp(-dtS * 6))
    } else if (st.r !== undefined) {
      head.current = angleLerp(head.current, st.r, 1 - Math.exp(-dtS * 3))
    }
    prev.current.copy(tmp)
    g.position.copy(tmp)
    g.rotation.y = head.current
    focusRef.current = st.x
    avatarRef.current.copy(tmp)
    if (DEV) window.__st = { t: +cur.current.toFixed(3), x: +st.x.toFixed(1), z: +st.z.toFixed(1), ui: st.ui }

    const p = moving ? (st.grad ? 'grad-walk' : 'walk') : st.pose
    // walk cycle matched to his real speed (Mixamo walk ~1.4 m/s at 1x)
    speedRef.current = moving ? THREE.MathUtils.clamp(speed / 1.45, 0.75, 1.9) : 1
    if (p !== poseRef.current) {
      poseRef.current = p
      setPose(p)
    }
    if (!free && st.ui !== uiRef.current) {
      uiRef.current = st.ui
      onUi(st.ui)
    }

    // camera
    if (!free) {
      tmp.set(st.x + st.cam[0], st.cam[1], st.z + st.cam[2])
      // portrait screens: close-ups centre him instead of leaving room for text
      const narrow = size.width / size.height < 0.9
      const lx = narrow && st.look[0] < 0 ? st.look[0] * 0.15 : st.look[0]
      const cx = narrow && st.look[0] < 0 ? st.cam[0] * 0.3 : st.cam[0]
      tmp.x = st.x + cx
      tmp2.set(st.x + lx, st.look[1], st.z + st.look[2])
      const k = snap.current > 0 ? 1 : 1 - Math.exp(-dtS * 2.4)
      camPos.current.lerp(tmp, k)
      camLook.current.lerp(tmp2, k)
      camera.position.copy(camPos.current)
      camera.lookAt(camLook.current)
    } else {
      camPos.current.copy(camera.position)
    }
  })

  return (
    <group ref={group}>
      <Hero pose={pose} speedRef={speedRef} />
      {pose.startsWith('grad') && <Confetti />}
    </group>
  )
}

/* free camera: orbit controls, with a smooth fly-to when a building is picked */
function FreeRig({ avatarRef, flyRef }) {
  const controls = useRef()
  const { camera } = useThree()
  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.target.copy(avatarRef.current).add(new THREE.Vector3(0, 1.2, 0))
    camera.position.copy(c.target).add(new THREE.Vector3(-14, 12, 26))
    c.update()
  }, [camera, avatarRef])
  useFrame((_, dt) => {
    const f = flyRef.current
    const c = controls.current
    if (!f || !c) return
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 2.5)
    camera.position.lerp(f.pos, k)
    c.target.lerp(f.look, k)
    c.update()
    if (camera.position.distanceTo(f.pos) < 0.3) flyRef.current = null
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={3}
      maxDistance={220}
      maxPolarAngle={Math.PI * 0.47}
      screenSpacePanning={false}
      onStart={() => (flyRef.current = null)}
    />
  )
}

/* graduation confetti around the avatar */
function Confetti() {
  const ref = useRef()
  const N = 220
  const parts = useMemo(() => {
    const cols = ['#f2b134', '#d4241f', '#5dcaa5', '#85b7eb', '#ed93b1', '#ffffff']
    return Array.from({ length: N }, () => ({
      p: new THREE.Vector3((Math.random() - 0.5) * 1.2, 2.2 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2),
      v: new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3),
      r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      w: (Math.random() - 0.5) * 12,
      c: cols[Math.floor(Math.random() * cols.length)],
      life: Math.random() * 0.6,
    }))
  }, [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => {
    const c = new THREE.Color()
    parts.forEach((q, i) => ref.current.setColorAt(i, c.set(q.c)))
    ref.current.instanceColor.needsUpdate = true
  }, [parts])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    parts.forEach((q, i) => {
      q.life += dt
      if (q.life > 3.2 || q.p.y < 0.05) {
        q.p.set((Math.random() - 0.5) * 1.2, 2.3 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2)
        q.v.set((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3)
        q.life = 0
      }
      q.v.y -= 4.2 * dt
      q.v.multiplyScalar(1 - 1.4 * dt)
      q.p.addScaledVector(q.v, dt)
      q.r.x += q.w * dt
      q.r.y += q.w * 0.7 * dt
      o.position.copy(q.p)
      o.rotation.copy(q.r)
      o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[null, null, N]}>
      <planeGeometry args={[0.05, 0.08]} />
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.5} emissive="#ffffff" emissiveIntensity={0.15} />
    </instancedMesh>
  )
}

/* screenshot mode */
function ShotRig({ shot }) {
  const { camera } = useThree()
  useEffect(() => {
    camera.position.set(...shot.cam)
    camera.lookAt(...shot.look)
  }, [shot, camera])
  return null
}

function Exposure({ v }) {
  const { gl } = useThree()
  useEffect(() => {
    gl.toneMappingExposure = v
  }, [gl, v])
  return null
}

/* ------------------------------------------------------------------ */
/*  overlay                                                            */
/* ------------------------------------------------------------------ */
const SunIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
)
const MoonIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" /></svg>
)

function Card({ u }) {
  return (
    <aside className="card glass" key={u.title}>
      <small className="kicker">{u.kicker}</small>
      <h2>{u.title}</h2>
      <p className="role">{u.role}</p>
      <p className="dates">{u.dates}</p>
      {u.points && (
        <ul>
          {u.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </aside>
  )
}

/* ending reveal: the cartoon portrait flips over to the real photo.
   Uses /img/me.webp when it exists, otherwise stays on the cartoon. */
const REAL_PHOTO = import.meta.env.BASE_URL + 'img/me.webp'
function Reveal() {
  const [real, setReal] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const instant = DEV && !!window.__instantPose // screenshot mode: show the photo side, no animation
  useEffect(() => {
    const img = new Image()
    img.onload = () => setReal(true)
    img.onerror = () => setReal(false)
    img.src = REAL_PHOTO
  }, [])
  useEffect(() => {
    if (!real) return
    const id = setTimeout(() => setFlipped(true), instant ? 0 : 900)
    return () => clearTimeout(id)
  }, [real])
  return (
    <div className="reveal-wrap">
      <button
        className={'reveal' + (flipped ? ' flipped' : '') + (instant ? ' instant' : '')}
        onClick={() => real && setFlipped((f) => !f)}
        aria-label={real ? 'Flip between cartoon and real photo' : 'Portrait'}
        disabled={!real}
      >
        <span className="face front"><img src={import.meta.env.BASE_URL + 'img/avatar-256.webp'} alt="Cartoon portrait of Rakesh" /></span>
        {real && <span className="face back"><img src={REAL_PHOTO} alt="Rakesh Kumar Kokkula" /></span>}
      </button>
      {real && (
        <div className="reveal-text">
          <b>{flipped ? 'This is the real me' : 'And behind the cartoon…'}</b>
          <small>Tap the photo to flip</small>
        </div>
      )}
    </div>
  )
}

/* header: its own fixed layer so it stays above the resume section */
function TopBar({ time, setTime, free, setFree, inResume }) {
  return (
    <div className={'hdr ' + time + (inResume ? ' on-resume' : '')}>
        <header className="top glass">
          <img className="avatar" src={import.meta.env.BASE_URL + 'img/avatar-96.webp'} alt="Rakesh Kumar Kokkula" width="34" height="34" />
          <b className="name">{PROFILE.name}</b>
          <span className="muted hide-sm">Portfolio</span>
          <div className="spacer" />
          <button className="skip" onClick={() => document.getElementById('resume')?.scrollIntoView({ behavior: 'smooth' })}>
            Resume
          </button>
          <button className="timebtn" onClick={() => setTime(time === 'night' ? 'morning' : 'night')} aria-label="Change time of day" aria-pressed={time === 'morning'}>
            <span className={'opt' + (time === 'morning' ? ' on' : '')}><SunIcon /><span className="hide-sm">Morning</span></span>
            <span className={'opt' + (time === 'night' ? ' on' : '')}><MoonIcon /><span className="hide-sm">Night</span></span>
          </button>
          <button className="toggle" onClick={() => setFree(!free)} aria-label="Free camera mode" aria-pressed={free}>
            <span className={!free ? 'on' : ''}>Story</span>
            <span className={free ? 'on' : ''}>Free</span>
          </button>
        </header>
    </div>
  )
}

function Overlay({ ui, time, setTime, free, setFree, freeCard, lastIdx, scrolled, goTo }) {
  const u = UI[free ? freeCard || 'none' : ui] || UI.none
  const idx = u.keepIdx ? lastIdx : u.idx
  return (
    <div className="ui">

      {!free && ui === 'intro' && (
        <div className={'hero' + (scrolled ? ' out' : '')} key="hero">
          <small>Hi, I am</small>
          <h1>{PROFILE.name}</h1>
          <p>{PROFILE.title}</p>
          <span className="tag">{PROFILE.tagline}</span>
          <div className="scroll">Scroll to walk my journey<i /></div>
        </div>
      )}
      {u.year && <div className="year" key={'y' + u.year}>{u.year}</div>}
      {u.title && <Card u={u} />}
      {free && !freeCard && (
        <aside className="card glass hint">
          <small className="kicker">Free mode</small>
          <p>{isTouch ? 'Drag to rotate · pinch to zoom · two fingers to pan' : 'Drag to rotate · right-drag to pan · scroll to zoom'}</p>
          <p className="dates">Click any building to fly in</p>
        </aside>
      )}
      {!free && u.contact && (
        <aside className="card glass contact" key="contact">
          <Reveal />
          <small className="kicker">That's the journey so far</small>
          <h2>Let's build something together</h2>
          <p className="role">{PROFILE.title} · Hyderabad</p>
          <div className="actions">
            <a className="btn primary" href={PROFILE.linkedin} target="_blank" rel="noreferrer">Connect on LinkedIn</a>
            <button className="btn" onClick={() => goTo(0)}>Walk again</button>
          </div>
        </aside>
      )}

      <footer className="timeline glass">
        {CHAPTERS.map((c, i) => (
          <button
            key={c.name}
            className={i < idx ? 'done' : i === idx ? 'now' : ''}
            onClick={() => goTo(JUMPS[c.jump])}
            aria-label={`Go to ${c.name}, ${c.year}`}
            aria-current={i === idx ? 'step' : undefined}
          >
            <i />
            {c.year}
            <small className="tl-name">{c.name}</small>
          </button>
        ))}
        <div className="line"><b style={{ width: `${Math.max(0, idx) * 20}%` }} /></div>
      </footer>
    </div>
  )
}

/* loading screen: shows real progress, fades once everything is in */
function Loader() {
  const { progress, active } = useProgress()
  const [gone, setGone] = useState(false)
  const done = !active && progress >= 100
  useEffect(() => {
    if (!done) return
    const id = setTimeout(() => setGone(true), 700)
    return () => clearTimeout(id)
  }, [done])
  if (gone) return null
  return (
    <div className={'loader' + (done ? ' done' : '')}>
      <img className="avatar big" src={import.meta.env.BASE_URL + 'img/avatar-256.webp'} alt="" width="88" height="88" />
      <div className="bar"><i style={{ width: `${Math.round(progress)}%` }} /></div>
      <small>Building the city… {Math.round(progress)}%</small>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  app                                                                */
/* ------------------------------------------------------------------ */
export default function App() {
  const params = new URLSearchParams(location.search)
  const shotMode = DEV && params.has('shot')
  const [n, setN] = useState(Number(params.get('shot') || 1))
  const [time, setTime] = useState(params.get('time') === 'morning' ? 'morning' : 'night')
  const [free, setFreeState] = useState(params.has('free'))
  const [ui, setUi] = useState('intro')
  const [lastIdx, setLastIdx] = useState(-1)
  const [freeCard, setFreeCard] = useState(null)
  // &still: hold the story at ?at= without scrolling (for screenshots)
  const still = DEV && params.has('still') ? parseFloat(params.get('at') || '0') : undefined
  if (DEV && (still !== undefined || shotMode)) window.__instantPose = true
  const progress = useScrollProgress(!shotMode, still)
  // short fade when jumping between chapters
  const [cut, setCut] = useState(0)
  useEffect(() => {
    const on = () => setCut((c) => c + 1)
    window.addEventListener('rk-jump', on)
    return () => window.removeEventListener('rk-jump', on)
  }, [])
  // fade the intro text the moment the visitor starts scrolling
  const [scrolled, setScrolled] = useState(false)
  const [inResume, setInResume] = useState(false)
  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 20)
      setInResume(window.scrollY > maxScroll() + window.innerHeight * 0.05)
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const focusRef = useRef(0)
  const avatarRef = useRef(new THREE.Vector3(0, 0.16, -6))
  const flyRef = useRef(null)

  const onUi = useCallback((k) => {
    setUi(k)
    const i = UI[k]?.idx
    if (i !== undefined && i >= 0 && !UI[k].keepIdx) setLastIdx(i)
    if (k === 'intro') setLastIdx(-1)
  }, [])

  // remember the story position when entering Free mode, restore it on the way back
  const savedY = useRef(0)
  const pendingJump = useRef(null)
  const setFree = useCallback((v) => {
    if (v) savedY.current = window.scrollY
    setFreeState(v)
    setFreeCard(null)
    flyRef.current = null
  }, [])

  // free mode: page scroll is locked so the wheel zooms the camera
  useEffect(() => {
    document.documentElement.classList.toggle('lock', free || shotMode || still !== undefined)
    if (!free && !shotMode && still === undefined && savedY.current) {
      window.scrollTo({ top: savedY.current, behavior: 'instant' })
      savedY.current = 0
    }
    if (!free && pendingJump.current !== null) {
      const t = pendingJump.current
      pendingJump.current = null
      requestAnimationFrame(() => scrollToT(t))
    }
  }, [free, shotMode, still])

  // timeline / Walk again: leave Free mode first if needed, then cut to the chapter
  const goTo = useCallback(
    (t) => {
      if (free) {
        pendingJump.current = t
        setFree(false)
      } else scrollToT(t)
    },
    [free, setFree]
  )

  const onPick = useCallback(
    (key) => {
      if (!free) {
        scrollToT(JUMPS[key])
        return
      }
      const c = co[key]
      const x = c ? c.x : COLLEGE.x
      const h = c ? c.floors * 3.2 : 12
      const back = Math.max(26, h * 1.5)
      flyRef.current = { pos: new THREE.Vector3(x - back * 0.45, h * 0.55 + 4, back), look: new THREE.Vector3(x, h * 0.45, -14) }
      setFreeCard(PICK_UI[key])
    },
    [free]
  )

  useEffect(() => {
    const at = parseFloat(params.get('at'))
    if (!Number.isNaN(at)) requestAnimationFrame(() => window.scrollTo({ top: at * maxScroll() }))
  }, [])

  useEffect(() => {
    if (!DEV) return
    window.__shot = (k) => setN(k)
    window.__time = (t) => setTime(t)
    window.__story = (t) => window.scrollTo({ top: t * maxScroll() })
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('t-morning', time === 'morning')
  }, [time])

  const th = TIMES[time]
  const shot = SHOTS[n]
  return (
    <>
      <div className={'app ' + time + (free ? ' free' : '') + (inResume ? ' in-resume' : '')}>
        <Canvas shadows dpr={isMobile ? [1, 1.5] : [1, 2]} camera={{ fov: isMobile ? 55 : 42, near: 0.1, far: 2000, position: [0.7, 1.5, -1.6] }} gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}>
          <Suspense fallback={null}>
            <Exposure v={th.exposure} />
            <World focusX={shotMode ? shot.focus : 0} focusRef={shotMode ? null : focusRef} time={time} onPick={shotMode ? null : onPick} />
            {shotMode ? (
              <>
                <ShotRig shot={shot} />
                <Hero position={shot.av.p} rotation={[0, shot.av.r, 0]} pose={shot.av.pose} />
              </>
            ) : (
              <>
                <Story progress={progress} free={free} onUi={onUi} focusRef={focusRef} avatarRef={avatarRef} flyRef={flyRef} />
                {free && <FreeRig avatarRef={avatarRef} flyRef={flyRef} />}
              </>
            )}
            <EffectComposer multisampling={0}>
              <SMAA />
              <Bloom mipmapBlur intensity={th.bloom} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
              <Vignette eskil={false} offset={0.25} darkness={time === 'night' ? 0.6 : 0.3} />
            </EffectComposer>
          </Suspense>
        </Canvas>
        {!(DEV && params.has('clean')) && (
          <Overlay ui={shotMode ? shot.ui : ui} time={time} setTime={setTime} free={free} setFree={setFree} freeCard={freeCard} lastIdx={lastIdx} scrolled={scrolled} goTo={goTo} />
        )}
        {cut > 0 && <div className="cut" key={cut} />}
        {!shotMode && <Loader />}
      </div>
      {!shotMode && still === undefined && <div className="scroller" style={{ height: `${KEYS.length * 42}vh` }} aria-hidden="true" />}
      {!shotMode && still === undefined && <Resume />}
      {!(DEV && params.has('clean')) && <TopBar time={time} setTime={setTime} free={free} setFree={setFree} inResume={inResume} />}
    </>
  )
}
