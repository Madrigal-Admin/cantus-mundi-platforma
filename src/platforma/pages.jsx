import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import AcasaDirijor from './AcasaDirijor.jsx'
import { DESCRIERI, MENIURI, menuPentru } from './menu.js'

export function PageHeader({ titlu, text, children }) {
  useEffect(() => {
    document.title = `${titlu} · Cantus Mundi`
  }, [titlu])
  return (
    <header className="pl-head">
      <div>
        <h1>{titlu}</h1>
        {text && <p>{text}</p>}
      </div>
      {children}
    </header>
  )
}

export function Acasa() {
  const { profil, esteAdmin } = useAuth()
  const [n, setN] = useState({ dirijori: 0, coristi: 0, regiuni: 0 })

  useEffect(() => {
    Promise.all([
      supabase.from('profile').select('id', { count: 'exact', head: true }).eq('rol', 'dirijor'),
      supabase.from('profile').select('id', { count: 'exact', head: true }).eq('rol', 'corist'),
      supabase.from('regiuni').select('id', { count: 'exact', head: true }),
    ]).then(([a, b, c]) => setN({ dirijori: a.count || 0, coristi: b.count || 0, regiuni: c.count || 0 }))
  }, [])

  return (
    <>
      <PageHeader titlu={`Bun venit${profil?.prenume ? ', ' + profil.prenume : ''}`} text={`${etichetaRol(profil.rol)}. Imaginea de ansamblu a platformei.`} />
      <section className="pl-cards">
        <Link to="/platforma/conturi" className="pl-card">
          <div className="n">{n.dirijori}</div>
          <div>dirijori cu cont</div>
        </Link>
        <div className="pl-card">
          <div className="n">{n.coristi}</div>
          <div>coriști cu cont</div>
        </div>
        {esteAdmin && (
          <Link to="/platforma/regiuni" className="pl-card">
            <div className="n">{n.regiuni}</div>
            <div>regiuni definite</div>
          </Link>
        )}
      </section>
      <p className="note">Statisticile despre coruri, coriști și evenimente apar aici după ce construim acele secțiuni.</p>
    </>
  )
}

// Pagina de start a platformei: Prezentare generală pentru admini; utilizatorii merg direct la prima lor secțiune.
export function Index() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <Acasa />
  if (profil.rol === 'dirijor') return <AcasaDirijor />
  const prima = menuPentru('corist').find((e) => e.grup)?.items[0]?.path || '/platforma/profil'
  return <Navigate to={prima} replace />
}

export function InCurand() {
  const { pathname } = useLocation()
  const id = pathname.split('/').pop()
  const gasit = Object.values(MENIURI).flat().flatMap((e) => (e.grup ? e.items : [e])).find((i) => i.path === pathname)
  const titlu = gasit?.label || 'Secțiune'
  return (
    <>
      <PageHeader titlu={titlu} text="Această secțiune se construiește într-una din etapele următoare." />
      <div className="alert alert-info">
        {DESCRIERI[id] || 'Detalii în curând.'}
        {gasit?.dupaConfirmare && <p>Se deblochează după ce reprezentantul zonal îți confirmă corul.</p>}
      </div>
    </>
  )
}
