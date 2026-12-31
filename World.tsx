import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, MutableRefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Sparkles, Text, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { db, url, World, Photo } from './main'

type Box = [number, number, number, number, number, number, string]
type Input = { keys: Set<string>; joy: [number, number]; yaw: number; pitch: number; z: number }

function layout(n: number) {
  const inHouse = n ? Math.min(4, Math.ceil(n / 3)) : 0, lane = n > 2 ? n - inHouse : n
  const house = -12 - Math.ceil(lane / 2) * 6, bridge = house - 20, party = bridge - 48
  return { lane, inHouse, house, bridge, party }
}
type L = ReturnType<typeof layout>

function boxes(l: L) {
  const b: Box[] = [], add = (...a: Box) => b.push(a)
  const hash = (x: number, z: number) => Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758) % 1
  const river = (z: number) => z < l.bridge && z > l.bridge - 30
  for (let z = 14; z > l.party - 30; z -= 2) for (let x = -24; x <= 24; x += 2) {
    const h = hash(x, z)
    if (river(z)) continue
    add(x, -1, z, 2, 2, 2, h > 0.5 ? '#5a9c3f' : '#4f8a3c')
    if (Math.abs(x) >= 18) add(x, h * 4, z, 2, 2 + h * 8, 2, h > 0.7 ? '#e8eef2' : '#6f7d6a')
    else if (Math.abs(x) >= 9 && h > 0.88) { add(x, 1.5, z, 0.7, 3, 0.7, '#6b4423'); add(x, 3.6, z, 2.6, 1.8, 2.6, '#2f6b35'); add(x, 5, z, 1.4, 1, 1.4, '#3d8042') }
    else if (h < 0.15) add(x + h * 4, 0.15, z, 0.15, 0.4, 0.15, h < 0.07 ? '#f2d14b' : '#e8759a')
  }
  for (let z = 6; z > l.party + 6; z -= 1) add(0, river(z) ? 0 : 0.03, z, 5, 0.1, 0.9, z % 2 ? '#9a6b3f' : '#86592f')
  for (let z = l.bridge; z > l.bridge - 30; z -= 2) for (const x of [-2.6, 2.6]) { add(x, 0.6, z, 0.25, 1.2, 0.25, '#6b4423'); add(x, 1.1, z - 1, 0.15, 0.15, 2, '#ffcf6e') }
  for (const x of [-3.2, 3.2]) add(x, 2.5, -3, 0.8, 5, 0.8, '#6b4423')
  add(0, 5.4, -3, 8, 1, 1, '#86592f')
  const h = l.house
  for (const x of [-5.3, 5.3]) add(x, 2.5, h - 7, 0.5, 5, 14, '#a9764a')
  for (const z of [h, h - 14]) { for (const x of [-4, 4]) add(x, 2.5, z, 3, 5, 0.5, '#8d5f38'); add(0, 4.5, z, 5, 1, 0.5, '#6b4423') }
  for (let i = 0; i < 5; i++) add(0, 5.3 + i * 0.6, h - 7, 12 - i * 2.4, 0.6, 15, i % 2 ? '#8c3b2e' : '#a34a38')
  return b
}

function Voxels({ data }: { data: Box[] }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color()
    data.forEach(([x, y, z, w, h, d, col], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); ref.current.setColorAt(i, c.set(col)) })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor!.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [data])
  return <instancedMesh ref={ref} args={[undefined, undefined, data.length]}><boxGeometry /><meshLambertMaterial /></instancedMesh>
}

const Label = (p: any) => <Text anchorX="center" anchorY="middle" textAlign="center" color="#fff4d6" outlineWidth={0.03} outlineColor="#2b1d12" {...p} />

function Picture({ p }: { p: Photo }) {
  const t = useTexture(url(p.thumb)); t.colorSpace = THREE.SRGBColorSpace
  const a = t.image.width / t.image.height, w = a > 1 ? 2.8 : 2.8 * a, h = a > 1 ? 2.8 / a : 2.8
  return <>
    <mesh><boxGeometry args={[w + 0.35, h + 0.35, 0.15]} /><meshLambertMaterial color="#6b4423" /></mesh>
    <mesh position-z={0.09}><planeGeometry args={[w, h]} /><meshBasicMaterial map={t} toneMapped={false} fog={false} /></mesh>
  </>
}
function Frame({ p, pos, ry, onOpen }: { p: Photo; pos: [number, number, number]; ry: number; onOpen: () => void }) {
  const [near, setNear] = useState(false)
  useFrame(({ camera }) => { if (!near && Math.abs(camera.position.z - pos[2]) < 30) setNear(true) })
  return <group position={pos} rotation-y={ry} onClick={e => { e.stopPropagation(); if (e.delta < 8) onOpen() }}>
    {near && <Suspense fallback={null}><Picture p={p} /></Suspense>}
    <Label position={[0, -1.8, 0.1]} fontSize={0.25}>{p.title}</Label>
  </group>
}

function Sky({ l }: { l: L }) {
  const { scene, camera } = useThree(), sun = useRef<THREE.HemisphereLight>(null!), clouds = useRef<THREE.Group>(null!)
  const c = useMemo(() => ['#8fcdf5', '#f2955c', '#0b1030'].map(x => new THREE.Color(x)), [])
  useEffect(() => { scene.background = c[0].clone(); scene.fog = new THREE.Fog(c[0].clone(), 25, 80) }, [])
  useFrame((s, d) => {
    const z = camera.position.z, a = THREE.MathUtils.clamp((l.house - z) / 20, 0, 1), n = THREE.MathUtils.clamp((l.bridge - z) / 30, 0, 1)
    const bg = scene.background as THREE.Color | null
    if (bg && scene.fog) { bg.copy(c[0]).lerp(c[1], a).lerp(c[2], n); scene.fog.color.copy(bg) }
    sun.current.intensity = 2.4 - n * 1.5
    clouds.current.position.x = Math.sin(s.clock.elapsedTime * 0.05) * 10
  })
  return <>
    <hemisphereLight ref={sun} args={['#fff1d0', '#3a4a2a', 2.4]} />
    <group ref={clouds}>{Array.from({ length: 16 }, (_, i) => <mesh key={i} position={[((i * 37) % 50) - 25, 15 + (i % 3), -i * ((14 - l.party) / 16)]}><boxGeometry args={[6, 1, 3]} /><meshBasicMaterial color="#fff" transparent opacity={0.7} /></mesh>)}</group>
  </>
}

function Fit() {
  const { camera, size } = useThree()
  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera, a = size.width / size.height
    c.fov = a < 1 ? Math.min(90, THREE.MathUtils.radToDeg(2 * Math.atan(0.55 / a))) : 70
    c.updateProjectionMatrix()
  }, [camera, size])
  return null
}

function Water({ z }: { z: number }) {
  const m = useRef<THREE.Group>(null!)
  useFrame(s => { m.current.children.forEach((c, i) => { c.position.y = -0.8 + Math.sin(s.clock.elapsedTime * 1.5 + i) * 0.12 }) })
  return <group ref={m}>{Array.from({ length: 15 }, (_, i) => <mesh key={i} position={[0, -0.8, z - i * 2 - 1]}><boxGeometry args={[50, 0.5, 2]} /><meshLambertMaterial color={i % 2 ? '#2f7fc1' : '#3a8fd0'} /></mesh>)}</group>
}

const DIGITS: Record<string, string> = { '2': '111001111100111', '0': '111101101101111', '7': '111001001001001' }
function Finale({ z }: { z: number }) {
  const digits = useMemo(() => [...'2027'].flatMap((n, k) => [...DIGITS[n]].flatMap((v, i): Box[] => v === '1' ? [[(k - 1.5) * 4 + (i % 3 - 1), 10 - Math.floor(i / 3), z - 10, 0.95, 0.95, 0.95, '#ffd45e']] : [])), [z])
  const fw = useRef<THREE.Group>(null!), lan = useRef<THREE.Group>(null!)
  const dirs = useMemo(() => new Float32Array(Array.from({ length: 120 }, () => new THREE.Vector3().randomDirection().multiplyScalar(0.6 + Math.random() * 0.4).toArray()).flat()), [])
  useFrame((s, d) => {
    fw.current.children.forEach((p, i) => { const k = (s.clock.elapsedTime * 0.5 + i * 0.37) % 1; p.scale.setScalar(0.2 + k * 6); ((p as THREE.Points).material as THREE.PointsMaterial).opacity = 1 - k })
    lan.current.children.forEach(o => { o.position.y += d * 0.8; if (o.position.y > 18) o.position.y = 0 })
  })
  return <>
    {digits.map(([x, y, zz, , , , c], i) => <mesh key={i} position={[x, y, zz]}><boxGeometry args={[0.95, 0.95, 0.95]} /><meshBasicMaterial color={c} fog={false} /></mesh>)}
    <group ref={fw}>{['#ff5d73', '#5de2ff', '#ffd45e', '#a6ff6b', '#d38bff', '#fff'].map((c, i) => <points key={c} position={[(i - 2.5) * 5, 12 + (i % 3) * 3, z - 14]}><bufferGeometry><bufferAttribute attach="attributes-position" count={120} array={dirs} itemSize={3} /></bufferGeometry><pointsMaterial color={c} size={0.3} transparent fog={false} /></points>)}</group>
    <group ref={lan}>{Array.from({ length: 30 }, (_, i) => <mesh key={i} position={[((i * 13) % 30) - 15, (i * 7) % 18, z - ((i * 5) % 16)]}><boxGeometry args={[0.5, 0.7, 0.5]} /><meshBasicMaterial color="#ffad42" /></mesh>)}</group>
  </>
}

function Player({ input, l, auto, paused, onFinale }: { input: MutableRefObject<Input>; l: L; auto: boolean; paused: boolean; onFinale: () => void }) {
  const done = useRef(false)
  useFrame(({ camera, clock }, raw) => {
    const d = Math.min(raw, 0.05), s = input.current, k = (a: string, b: string) => Number(s.keys.has(a) || s.keys.has(b))
    const p = camera.position
    if (!done.current && p.z < l.party + 10) { done.current = true; onFinale() }
    if (done.current) {
      p.lerp(new THREE.Vector3(Math.sin(clock.elapsedTime * 0.2) * 5, 4, l.party + 14), d * 0.8)
      camera.lookAt(0, 8, l.party - 10); return
    }
    if (!paused) {
      s.yaw += (k('q', 'q') - k('e', 'e')) * d * 1.8
      let f = k('w', 'arrowup') - k('s', 'arrowdown') - s.joy[1], r = k('d', 'arrowright') - k('a', 'arrowleft') + s.joy[0]
      if (auto) { f = 0.7; s.yaw *= 1 - d; s.pitch *= 1 - d; p.x *= 1 - d }
      const v = 6 * d
      p.x = THREE.MathUtils.clamp(p.x + (-Math.sin(s.yaw) * f + Math.cos(s.yaw) * r) * v, p.z < l.bridge && p.z > l.bridge - 30 ? -2 : -3.2, p.z < l.bridge && p.z > l.bridge - 30 ? 2 : 3.2)
      p.z = THREE.MathUtils.clamp(p.z + (-Math.cos(s.yaw) * f - Math.sin(s.yaw) * r) * v, l.party, 10)
    }
    s.z = p.z
    camera.rotation.set(s.pitch, s.yaw, 0, 'YXZ')
  })
  return null
}

export default function Viewer({ slug }: { slug: string }) {
  const [w, setW] = useState<World>(), [err, setErr] = useState('')
  const [started, setStarted] = useState(false), [auto, setAuto] = useState(false), [open, setOpen] = useState<number>()
  const [found, setFound] = useState(new Set<number>()), [finale, setFinale] = useState(false), [run, setRun] = useState(0)
  const input = useRef<Input>({ keys: new Set(), joy: [0, 0], yaw: 0, pitch: 0, z: 8 })
  const drag = useRef<{ id: number; x: number; y: number }>(), audio = useRef<HTMLAudioElement>(null)
  useEffect(() => { db.rpc('get_world', { p_slug: slug }).maybeSingle().then(({ data, error }) => data ? setW(data as World) : setErr(error?.message ?? 'This memory world was not found. Check the link.')) }, [slug])
  useEffect(() => {
    const k = input.current.keys, down = (e: KeyboardEvent) => { k.add(e.key.toLowerCase()); if (e.key === 'Escape') setOpen(undefined) }
    const up = (e: KeyboardEvent) => k.delete(e.key.toLowerCase()), clear = () => k.clear()
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear) }
  }, [])
  const l = useMemo(() => layout(w?.photos.length ?? 0), [w]), world = useMemo(() => boxes(l), [l])
  if (!w) return <p className="p-6">{err || 'Building your world…'}</p>

  const show = (i: number) => { setOpen(i); setFound(s => new Set(s).add(i)) }
  const frame = (i: number, x: number, z: number) => <Frame key={i} p={w.photos[i]} pos={[x, 2.2, z]} ry={x < 0 ? 1.2 : -1.2} onOpen={() => show(i)} />
  const openNearest = () => {
    const z = input.current.z
    const spots = w.photos.map((_, i) => i < l.lane ? -8 - Math.floor(i / 2) * 6 : l.house - 4 - Math.floor((i - w.photos.length + l.inHouse) / 2) * 6)
    if (spots.length) show(spots.reduce((best, v, i) => Math.abs(v - z) < Math.abs(spots[best] - z) ? i : best, 0))
  }
  const lines = w.bridge.split('\n').filter(Boolean), p = open === undefined ? null : w.photos[open]
  const joy = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.buttons) return
    const r = e.currentTarget.getBoundingClientRect(), c = (v: number) => Math.max(-1, Math.min(1, v))
    input.current.joy = [c((e.clientX - r.x) / 56 - 1), c((e.clientY - r.y) / 56 - 1)]
  }
  const stop = () => { input.current.joy = [0, 0] }
  const replay = () => { Object.assign(input.current, { yaw: 0, pitch: 0, joy: [0, 0], z: 8 }); setOpen(undefined); setFinale(false); setFound(new Set()); setAuto(false); setRun(r => r + 1) }

  return <div className="fixed inset-0 select-none">
    <div className="absolute inset-0 touch-none"
      onPointerDown={e => { drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY } }}
      onPointerMove={e => { const g = drag.current; if (!g || g.id !== e.pointerId || !e.buttons) return
        const s = input.current; s.yaw += (e.clientX - g.x) * 0.005; s.pitch = Math.max(-0.8, Math.min(0.8, s.pitch + (e.clientY - g.y) * 0.004)); g.x = e.clientX; g.y = e.clientY }}>
      <Canvas key={run} dpr={[1, 1.5]} camera={{ position: [0, 2.2, 8], fov: 70 }}>
        <Fit /><Sky l={l} /><Voxels data={world} /><Water z={l.bridge} />
        <Sparkles count={200} scale={[20, 6, -l.party]} position={[0, 3, l.party / 2]} size={3} color="#ffe9a0" />
        {Array.from({ length: Math.ceil(-l.party / 8) }, (_, i) => [-2.9, 2.9].map(x => <mesh key={i + ':' + x} position={[x, 1.6, -i * 8 - 1]}><boxGeometry args={[0.35, 0.45, 0.35]} /><meshBasicMaterial color="#ffc15a" /></mesh>))}
        <pointLight position={[0, 4, l.house - 7]} intensity={40} color="#ffb45e" />
        <Suspense fallback={null}>
          <Label position={[0, 5.4, -2.4]} fontSize={0.65} maxWidth={7.5}>{w.name}</Label>
          <Label position={[0, 3.6, -3]} fontSize={0.32} maxWidth={5}>{`Welcome to your world, ${w.name}. Every step holds a memory.`}</Label>
          <Label position={[0, 4.3, l.house + 0.3]} fontSize={0.5}>House of Memories</Label>
          <Label position={[0, 4, l.bridge + 1]} fontSize={0.7}>Goodbye 2026</Label>
          {lines.map((t, i) => <Label key={i} position={[0, 3, l.bridge - 4 - i * (24 / lines.length)]} fontSize={0.35} maxWidth={4.5}>{t}</Label>)}
        </Suspense>
        {Array.from({ length: l.lane }, (_, i) => frame(i, i % 2 ? 4.2 : -4.2, -8 - Math.floor(i / 2) * 6))}
        {Array.from({ length: l.inHouse }, (_, j) => frame(w.photos.length - l.inHouse + j, j % 2 ? 4.9 : -4.9, l.house - 4 - Math.floor(j / 2) * 6))}
        {finale && <Finale z={l.party} />}
        <Player input={input} l={l} auto={auto} paused={!started || !!p} onFinale={() => setFinale(true)} />
      </Canvas>
    </div>
    {w.audio_path && <audio ref={audio} src={url(w.audio_path)} />}
    <div className="bar absolute left-2 right-2 flex flex-wrap gap-2 items-center">
      <span className="bg-black/60 px-3 py-2">Memories {found.size}/{w.photos.length}</span>
      <button onClick={() => setAuto(!auto)}>{auto ? 'Stop guide' : 'Guide me'}</button>
      {document.fullscreenEnabled && <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>Full screen</button>}
      {w.audio_path && <button onClick={() => audio.current!.paused ? audio.current!.play() : audio.current!.pause()}>Voice message</button>}
      <button onClick={replay}>Replay</button>
      {!finale && w.photos.length > 0 && <button onClick={openNearest}>Open nearest photo</button>}
    </div>
    {!finale && <div aria-label="Move joystick" className="joy absolute left-4 w-28 h-28 rounded-full bg-white/25 touch-none"
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); joy(e) }} onPointerMove={joy} onPointerUp={stop} onPointerCancel={stop} />}
    {!started && <div className="absolute inset-0 grid place-content-center text-center bg-black/60 p-6 gap-4">
      <h1 className="text-4xl">{w.name}, your world is ready</h1><p>Move with WASD, arrow keys or the joystick. Drag or press Q and E to look. Tap a photo to open it.</p>
      <button onClick={() => { setStarted(true); audio.current?.play() }}>Enter world</button></div>}
    {finale && <div className="end absolute inset-x-4 max-h-[40dvh] overflow-y-auto text-center bg-black/60 p-4"><h2 className="text-3xl">Happy New Year, {w.name}</h2><p className="whitespace-pre-line">{w.message}</p></div>}
    {p && <div className="absolute inset-0 bg-black/95 overflow-y-auto flex flex-col items-center p-4 gap-2 text-center">
      <img src={url(p.path)} alt={p.title} className="mt-auto max-h-[65dvh] max-w-full shrink-0 object-contain" />
      <h2 className="text-2xl">{p.title}</h2><p>{p.date}</p><p className="whitespace-pre-line">{p.message}</p>
      <button autoFocus className="mb-auto shrink-0" onClick={() => setOpen(undefined)}>Close</button></div>}
  </div>
}
