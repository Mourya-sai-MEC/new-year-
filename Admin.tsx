import { useEffect, useState } from 'react'
import { db, url, World, Photo } from './main'

const blank = (): World => ({ slug: crypto.randomUUID(), name: '', message: 'Happy New Year 2027!', bridge: 'Thank you for 2026\nHere is to new adventures', audio_path: null, photos: [] })

async function upload(uid: string, file: Blob, ext: string) {
  const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const { error } = await db.storage.from('memories').upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}
async function shrink(file: File) {
  const img = await createImageBitmap(file), s = Math.min(1, 1024 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise<Blob>(r => c.toBlob(b => r(b!), 'image/jpeg', 0.9))
}

export default function Admin() {
  const [uid, setUid] = useState<string>(), [list, setList] = useState<World[]>([])
  const [w, setW] = useState<World>(), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const [removed, setRemoved] = useState<string[]>([])
  useEffect(() => { const { data } = db.auth.onAuthStateChange((_, s) => setUid(s?.user.id)); return () => data.subscription.unsubscribe() }, [])
  const load = () => db.from('worlds').select('*').order('created_at', { ascending: false }).then(({ data, error }) => error ? setNote(error.message) : setList(data!))
  useEffect(() => { if (uid) load() }, [uid])

  if (!uid) return (
    <form className="max-w-sm mx-auto p-6 space-y-3" onSubmit={async e => {
      e.preventDefault(); const f = new FormData(e.currentTarget)
      const { error } = await db.auth.signInWithPassword({ email: String(f.get('e')), password: String(f.get('p')) })
      setNote(error?.message ?? '')
    }}>
      <h1 className="text-3xl">The Memory World</h1>
      <input name="e" type="email" placeholder="Email" required /><input name="p" type="password" placeholder="Password" required />
      <button>Sign in</button><p>{note}</p>
    </form>)

  const run = async (fn: () => Promise<void>) => { setBusy(true); setNote(''); try { await fn() } catch (e: any) { setNote(e.message) } setBusy(false) }
  const edit = (i: number, p: Partial<Photo>) => setW(x => ({ ...x!, photos: x!.photos.map((q, j) => j === i ? { ...q, ...p } : q) }))
  const move = (i: number, d: number) => { const a = [...w!.photos], j = i + d; if (a[j]) { [a[i], a[j]] = [a[j], a[i]]; setW({ ...w!, photos: a }) } }
  const open = (x?: World) => { setW(x); setRemoved([]); setNote('') }
  const save = () => run(async () => {
    const { id, ...row } = w!
    const { data, error } = await db.from('worlds').upsert(id ? { id, ...row } : row).select().single()
    if (error) throw error
    if (removed.length) await db.storage.from('memories').remove(removed)
    setW(data); setRemoved([]); await load(); setNote('Saved')
  })
  const link = w && `${location.origin}/w/${w.slug}`

  return (
    <main className="max-w-2xl mx-auto p-4 space-y-3">
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => open(blank())}>New world</button>
        {list.map(x => <button key={x.id} onClick={() => open(x)}>{x.name}</button>)}
        <button onClick={() => db.auth.signOut()}>Sign out</button>
      </div>
      {w && <>
        <label>Recipient’s name<input value={w.name} onChange={e => setW({ ...w, name: e.target.value })} /></label>
        <label>New Year message<textarea value={w.message} onChange={e => setW({ ...w, message: e.target.value })} /></label>
        <label>Bridge messages (one per line)<textarea value={w.bridge} onChange={e => setW({ ...w, bridge: e.target.value })} /></label>
        <label className="block">Photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e => {
          const files = Array.from(e.target.files ?? []); e.target.value = ''
          run(async () => { for (const f of files) {
            const path = await upload(uid, f, f.name.split('.').pop()!), thumb = await upload(uid, await shrink(f), 'jpg')
            setW(x => ({ ...x!, photos: [...x!.photos, { path, thumb, title: '', date: '', message: '' }] }))
          } })
        }} /></label>
        {w.photos.map((p, i) => <div key={p.path} className="flex flex-col sm:flex-row gap-2 border-2 border-amber-800 p-2">
          <a href={url(p.path)} target="_blank"><img src={url(p.thumb)} className="w-24 h-24 object-contain" alt="Preview" /></a>
          <div className="flex-1 space-y-1">
            <input placeholder="Title" value={p.title} onChange={e => edit(i, { title: e.target.value })} />
            <input type="date" value={p.date} onChange={e => edit(i, { date: e.target.value })} />
            <textarea placeholder="Personal message" value={p.message} onChange={e => edit(i, { message: e.target.value })} />
            <button onClick={() => move(i, -1)}>Move up</button> <button onClick={() => move(i, 1)}>Move down</button>{' '}
            <button onClick={() => { setRemoved([...removed, p.path, p.thumb]); setW({ ...w, photos: w.photos.filter((_, j) => j !== i) }) }}>Delete</button>
          </div>
        </div>)}
        <label className="block">Audio message (optional)<input type="file" accept="audio/*" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => {
          const path = await upload(uid, f, f.name.split('.').pop()!)
          if (w.audio_path) setRemoved(r => [...r, w.audio_path!])
          setW(x => ({ ...x!, audio_path: path }))
        }) }} /></label>
        {w.audio_path && <audio controls src={url(w.audio_path)} />}
        <div className="flex gap-2"><button disabled={busy || !w.name} onClick={save}>{busy ? 'Working…' : 'Save world'}</button>
          {w.id && <button onClick={() => navigator.clipboard.writeText(link!).then(() => setNote('Link copied'))}>Copy link</button>}</div>
        {w.id && <a className="underline break-all" href={link} target="_blank">{link}</a>}
      </>}
      <p role="status">{note}</p>
    </main>)
}
