// Dev tool: merges character.fbx + animation FBXs into one GLB (character once,
// all clips attached) and saves it to public/models/rakesh-raw.glb.
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

const log = (m) => (document.getElementById('log').textContent += '\n' + m)
const load = (u) => new FBXLoader().loadAsync('/models-src/' + u)

function toStandard(m) {
  const s = new THREE.MeshStandardMaterial({ name: m.name, map: m.map || null, normalMap: m.normalMap || null, color: m.map ? 0xffffff : m.color, roughness: 0.72, metalness: 0, transparent: m.transparent, alphaTest: m.alphaTest || (m.transparent ? 0.4 : 0), side: m.side })
  if (s.map) s.map.colorSpace = THREE.SRGBColorSpace
  return s
}

try {
  const [char, walk, idle, typing, wave] = await Promise.all(['character.fbx', 'walk.fbx', 'Idle.fbx', 'Typing.fbx', 'Waving.fbx'].map(load))
  log('loaded fbx files')
  char.traverse((o) => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(toStandard) : toStandard(o.material)
  })
  // wait for embedded texture images, drop any that never arrive
  const texWaits = []
  char.traverse((o) => {
    if (!o.isMesh) return
    for (const m of [].concat(o.material)) {
      for (const k of ['map', 'normalMap']) {
        const t = m[k]
        if (!t) continue
        texWaits.push(new Promise((res) => {
          const img = t.image
          const ok = () => img && (img.width || img.naturalWidth)
          if (ok() && (img.complete === undefined || img.complete)) return res()
          if (!img) { m[k] = null; return res() }
          const done = () => { if (!ok()) m[k] = null; res() }
          img.addEventListener?.('load', done, { once: true })
          img.addEventListener?.('error', () => { m[k] = null; res() }, { once: true })
          setTimeout(done, 8000)
        }))
      }
      m.needsUpdate = true
    }
  })
  await Promise.all(texWaits)
  let nt = 0
  char.traverse((o) => o.isMesh && [].concat(o.material).forEach((m) => (nt += !!m.map + !!m.normalMap)))
  log('textures ready: ' + nt)
  const clips = []
  for (const [name, src] of [['walk', walk], ['idle', idle], ['typing', typing], ['wave', wave]]) {
    const c = src.animations[0]
    if (!c) { log('no clip in ' + name); continue }
    c.name = name
    // keep only tracks whose bone exists in the character
    c.tracks = c.tracks.filter((t) => char.getObjectByName(t.name.split('.')[0]))
    clips.push(c)
    log(`${name}: ${c.duration.toFixed(2)}s, ${c.tracks.length} tracks`)
  }
  const glb = await new GLTFExporter().parseAsync(char, { binary: true, animations: clips, maxTextureSize: 2048 })
  log('exported ' + (glb.byteLength / 1e6).toFixed(2) + ' MB')
  const r = await fetch('/__save?name=rakesh-raw.glb', { method: 'POST', body: glb })
  log('saved: ' + (await r.text()))
  window.__done = true
} catch (e) {
  log('ERROR ' + e.message)
  window.__done = 'error'
}
