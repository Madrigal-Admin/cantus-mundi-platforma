import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import AcasaDirijor from './AcasaDirijor.jsx'
import { incarcaListaCoruri, incarcaListaDirijori, incarcaRegiuniMele, numarDeRezolvat } from '../lib/admin.js'
import { DESCRIERI, MENIURI, menuPentru } from './menu.js'
import { Icon } from './Icon.jsx'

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

// Un cadran din pagina de start: icoană, număr și eticheta, ca legătură către secțiune.
export function Tile({ la, pic, tip = '', n, eticheta }) {
  return (
    <Link to={la} className="pl-card" title={eticheta}>
      <span className={`pl-card-ic ${tip}`}><Icon name={pic} className="" /></span>
      <span>
        <span className="l">{eticheta}</span>
        <span className="n">{n}</span>
      </span>
    </Link>
  )
}

export function Acasa() {
  const { profil, esteAdmin } = useAuth()
  const [n, setN] = useState({ deRezolvat: 0, confirmate: 0, dirijori: 0, regiuni: 0, coristi: 0 })
  const [regiuniMele, setRegiuniMele] = useState([])

  useEffect(() => {
    // Adminul General: toată țara. Reprezentantul: doar regiunile lui (aceleași liste ca la Coruri și Dirijori).
    const cifre = esteAdmin
      ? Promise.all([
          numarDeRezolvat(),
          supabase.from('coruri').select('id', { count: 'exact', head: true }).eq('status', 'confirmat'),
          supabase.from('profile').select('id', { count: 'exact', head: true }).eq('rol', 'dirijor'),
          supabase.from('regiuni').select('id', { count: 'exact', head: true }),
        ]).then(([deRezolvat, b, c, d]) => ({ deRezolvat, confirmate: b.count || 0, dirijori: c.count || 0, regiuni: d.count || 0 }))
      : Promise.all([incarcaListaCoruri(), incarcaListaDirijori(), incarcaRegiuniMele(profil.id)]).then(([c, d, r]) => {
          setRegiuniMele(r.map((x) => x.nume))
          const mele = c.filter((x) => x.gestionez)
          return {
            deRezolvat: mele.filter((x) => x.de_rezolvat).length,
            confirmate: mele.filter((x) => x.status === 'confirmat').length,
            coristi: mele.reduce((s, x) => s + (x.nr_coristi || 0), 0),
            dirijori: d.filter((x) => x.gestionez).length,
          }
        })
    cifre.then((x) => setN((v) => ({ ...v, ...x }))).catch(() => {})
  }, [esteAdmin, profil.id])

  const unde = regiuniMele.length === 1 ? `în ${regiuniMele[0]}` : 'în regiunile tale'
  return (
    <>
      <PageHeader
        titlu={`Bun venit${profil?.prenume ? ', ' + profil.prenume : ''}`}
        text={esteAdmin ? `${etichetaRol(profil.rol)}. Imaginea de ansamblu a platformei.` : `${etichetaRol(profil.rol)}${regiuniMele.length ? ` · ${regiuniMele.length === 1 ? 'regiunea' : 'regiunile'} ${regiuniMele.join(', ')}` : ' · încă nu ai regiuni atribuite'}.`}
      />
      <section className="pl-cards">
        <Tile la="/platforma/coruri?vezi=de_rezolvat" pic="inbox" tip="warn" n={n.deRezolvat} eticheta={esteAdmin ? 'Coruri de rezolvat' : `De rezolvat ${unde}`} />
        <Tile la="/platforma/coruri" pic="music" tip="ok" n={n.confirmate} eticheta={esteAdmin ? 'Coruri confirmate' : `Coruri confirmate ${unde}`} />
        <Tile la="/platforma/dirijori" pic="user" n={n.dirijori} eticheta={esteAdmin ? 'Dirijori cu cont' : `Dirijori ${unde}`} />
        {esteAdmin ? (
          <Tile la="/platforma/regiuni" pic="pin" tip="gri" n={n.regiuni} eticheta="Regiuni definite" />
        ) : (
          <Tile la="/platforma/coruri" pic="users" tip="gri" n={n.coristi} eticheta={`Coriști ${unde}`} />
        )}
      </section>
      <p className="note">Statisticile detaliate (pe regiuni, județe, mediu, vârstă) vin cu secțiunea Dashboard.</p>
    </>
  )
}

// Pagina de start a platformei: Acasă pentru admini; utilizatorii merg direct la prima lor secțiune.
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
