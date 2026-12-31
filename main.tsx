import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import './style.css'
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export const url = (p: string) => db.storage.from('memories').getPublicUrl(p).data.publicUrl
export type Photo = { path: string; thumb: string; title: string; date: string; message: string }
export type World = { id?: string; slug: string; name: string; message: string; bridge: string; audio_path: string | null; photos: Photo[] }
const Admin = lazy(() => import('./Admin')), Viewer = lazy(() => import('./World'))
const slug = location.pathname.match(/^\/w\/([\w-]+)/)?.[1]
createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p className="p-6">Loading…</p>}>{slug ? <Viewer slug={slug} /> : <Admin />}</Suspense>)
