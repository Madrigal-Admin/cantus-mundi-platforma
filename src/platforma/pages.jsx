import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import AcasaDirijor from './AcasaDirijor.jsx'
import { incarcaZone, numarCereri } from '../lib/cereri.js'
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
  const [n, setN] = useState({ cereri: 0, confirmate: 0, dirijori: 0, regiuni: 0 })

  useEffect(() => {
    Promise.all([
      incarcaZone(profil, esteAdmin).then((z) => numarCereri(z, esteAdmin)),
      supabase.from('coruri').select('id', { count: 'exact', head: true }).eq('status', 'confirmat'),
      supabase.from('profile').select('id', { count: 'exact', head: true }).eq('rol', 'dirijor'),
      supabase.from('regiuni').select('id', { count: 'exact', head: true }),
    ])
      .then(([cereri, b, c, d]) => setN({ cereri, confirmate: b.count || 0, dirijori: c.count || 0, regiuni: d.count || 0 }))
      .catch(() => {})
  }, [profil, esteAdmin])

  return (
    <>
      <PageHeader titlu={`Bun venit${profil?.prenume ? ', ' + profil.prenume : ''}`} text={`${etichetaRol(profil.rol)}. Imaginea de ansamblu a platformei.`} />
      <section className="pl-cards">
        <Link to="/platforma/cereri" className="pl-card">
          <div className="n">{n.cereri}</div>
          <div>{esteAdmin ? 'cereri de confirmat' : 'cereri de confirmat în regiunile tale'}</div>
        </Link>
        <Link to="/platforma/coruri" className="pl-card">
          <div className="n">{n.confirmate}</div>
          <div>coruri confirmate (toată țara)</div>
        </Link>
        <Link to="/platforma/conturi" className="pl-card">
          <div className="n">{n.dirijori}</div>
          <div>dirijori cu cont</div>
        </Link>
        {esteAdmin && (
          <Link to="/platforma/regiuni" className="pl-card">
            <div className="n">{n.regiuni}</div>
            <div>regiuni definite</div>
          </Link>
        )}
      </section>
      <p className="note">Statisticile detaliate (pe regiuni, județe, mediu, vârstă) vin cu secțiunea Dashboard.</p>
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
