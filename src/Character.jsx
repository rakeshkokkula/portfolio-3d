import { useEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

/* Rakesh's Mixamo character, with the walk and idle clips.
   Poses from the story map to clips; missing clips fall back to idle. */
// one compressed file: character + walk/idle/typing clips (built by convert.html + npm run models)
const MODEL = import.meta.env.BASE_URL + 'models/rakesh.glb'
useGLTF.preload(MODEL)
const POSE_CLIP = { walk: 'walk', 'grad-walk': 'walk', idle: 'idle', point: 'wave', wave: 'wave', grad: 'wave', typing: 'typing' }
const HEIGHT = 1.78 // metres

// keep the character walking in place: the story moves him along the road
function inPlace(clip) {
  const c = clip.clone()
  c.tracks.forEach((t) => {
    if (/Hips\.position$/.test(t.name)) {
      const v = t.values
      const x0 = v[0], z0 = v[2]
      for (let i = 0; i < v.length; i += 3) {
        v[i] = x0
        v[i + 2] = z0
      }
    }
  })
  return c
}

/* graduation: the model's red baseball cap is part of the body mesh, so it
   can't be hidden. Instead red texels above forehead height turn black, so
   the cap crown + the mortarboard board read as a graduation cap.
   uCapY is a world-space height, updated every frame from his feet. */
const CAP_FROM_FEET = 1.5 // metres: below this nothing is recoloured
export const capUniforms = { uGrad: { value: 0 }, uCapY: { value: 99 } }
if (import.meta.env.DEV) window.__cap = capUniforms
function capShader(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrad = capUniforms.uGrad
    sh.uniforms.uCapY = capUniforms.uCapY
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCapY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCapY = (modelMatrix * vec4(transformed, 1.0)).y;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCapY;\nuniform float uGrad;\nuniform float uCapY;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uGrad > 0.5 && vCapY > uCapY) {
          vec3 c = diffuseColor.rgb;
          // linear colour space: only strongly red texels (the cap), not skin or hair
          if (c.r > 0.12 && c.g < c.r * 0.22 && c.b < c.r * 0.22) diffuseColor.rgb = vec3(0.012, 0.012, 0.016) + c.r * 0.02;
        }`
      )
  }
  mat.customProgramCacheKey = () => 'capShader'
}

const capMat = new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.6 })
const gold = new THREE.MeshStandardMaterial({ color: '#f2b134', roughness: 0.4, metalness: 0.3 })
function GradCap() {
  return (
    <group>
      <mesh castShadow material={capMat} position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.1, 0.11, 0.06, 24]} />
      </mesh>
      <mesh castShadow material={capMat} position={[0, 0.068, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.36, 0.016, 0.36]} />
      </mesh>
      <mesh material={gold} position={[0, 0.08, 0]}>
        <sphereGeometry args={[0.012, 10, 8]} />
      </mesh>
      <mesh material={gold} position={[0.17, 0.02, 0.06]}>
        <capsuleGeometry args={[0.008, 0.09, 4, 8]} />
      </mesh>
    </group>
  )
}
function Degree() {
  return (
    <group>
      <mesh castShadow material={new THREE.MeshStandardMaterial({ color: '#f4ecd8', roughness: 0.8 })}>
        <cylinderGeometry args={[0.024, 0.024, 0.26, 18]} />
      </mesh>
      <mesh material={new THREE.MeshStandardMaterial({ color: '#b5161c' })}>
        <cylinderGeometry args={[0.027, 0.027, 0.03, 18]} />
      </mesh>
    </group>
  )
}

export default function Character({ pose = 'idle', speed = 1, speedRef, ...props }) {
  const gltf = useGLTF(MODEL)
  const base = gltf.scene

  const { model, scale, headBone, handBone, headTop } = useMemo(() => {
    const m = cloneSkinned(base)
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true
        o.receiveShadow = true
        if (/Body/.test(o.material.name)) {
          o.material = o.material.clone()
          capShader(o.material)
        }
        o.frustumCulled = false
      }
    })
    const box = new THREE.Box3().setFromObject(base)
    const h = box.max.y - box.min.y || 180
    let headBone = null, handBone = null
    m.traverse((o) => {
      if (o.isBone && /Head$/.test(o.name)) headBone = o
      if (o.isBone && /RightHand$/.test(o.name)) handBone = o
    })
    // height of the top of the head above the head bone, in model units
    let headTop = 25
    if (headBone) {
      m.updateMatrixWorld(true)
      const hp = new THREE.Vector3().setFromMatrixPosition(headBone.matrixWorld)
      headTop = box.max.y - hp.y
    }
    return { model: m, scale: HEIGHT / h, headBone, handBone, headTop }
  }, [base])

  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  const actions = useMemo(() => {
    const a = {}
    for (const c of gltf.animations) a[c.name] = mixer.clipAction(inPlace(c))
    return a
  }, [mixer, gltf.animations])

  const current = useRef(null)
  useEffect(() => {
    const next = actions[POSE_CLIP[pose] || 'idle'] || actions.idle
    if (!next || current.current === next) return
    if (import.meta.env.DEV && window.__instantPose) {
      // screenshot mode: no blend, so captures never catch a half-finished crossfade
      if (current.current) current.current.stop()
      next.reset().setEffectiveTimeScale(speed).play()
    } else {
      next.reset().setEffectiveTimeScale(speed).fadeIn(0.5).play()
      if (current.current) current.current.fadeOut(0.5)
    }
    current.current = next
  }, [pose, actions, speed])

  // start at a random point so several characters never move in sync
  const offset = useRef(Math.random() * 3)
  useEffect(() => {
    mixer.setTime(offset.current)
  }, [mixer])

  // debug: world positions of key bones (used to fit the desk + chair)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__bones = () => {
      const out = {}
      model.traverse((o) => {
        if (o.isBone && /(Hips|LeftHand|RightHand|HandIndex1|HandIndex3|HandIndex4|HandMiddle3|HandMiddle4|Head)$/.test(o.name)) {
          const v = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)
          out[o.name.replace('mixamorig', '')] = [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]
        }
      })
      return out
    }
  }, [model])

  const feet = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    model.getWorldPosition(feet)
    capUniforms.uCapY.value = feet.y + CAP_FROM_FEET
  })
  useFrame((_, dt) => mixer.update(Math.min(dt, 0.05) * (speedRef ? speedRef.current : 1)))

  const grad = pose === 'grad' || pose === 'grad-walk'
  capUniforms.uGrad.value = grad ? 1 : 0
  const inv = 1 / scale // bone space is in model units (cm)
  return (
    <group {...props}>
      <primitive object={model} scale={scale} />
      {grad && headBone && createPortal(
        <group position={[0, headTop * 0.92, 0]} scale={inv} rotation={[-0.12, 0, 0.05]}>
          <GradCap />
        </group>,
        headBone
      )}
      {grad && handBone && createPortal(
        <group position={[0, 9, 3]} scale={inv} rotation={[0, 0, Math.PI / 2]}>
          <Degree />
        </group>,
        handBone
      )}
    </group>
  )
}
