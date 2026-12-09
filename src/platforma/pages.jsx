import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import AcasaDirijor from './AcasaDirijor.jsx'
import { DE_REZOLVAT, incarcaListaCoruri, incarcaRegiuniMele } from '../lib/admin.js'
import { formatData, formatDataOra } from '../lib/coruri.js'
import { azi, dataScurta, incarcaEvenimente, ore } from '../lib/evenimente.js'
import { destinatie } from '../lib/notificari.js'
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

// „Acasă” pentru Admini și reprezentanți: ce ai de făcut azi (nu statistici: acelea sunt în Dashboard).
// Reprezentantul vede doar regiunile lui (lista corurilor vine deja filtrată prin `gestionez`).
export function Acasa() {
  const { profil, esteAdmin } = useAuth()
  const [coruri, setCoruri] = useState(null)
  const [evenimente, setEvenimente] = useState([])
  const [recente, setRecente] = useState([])
  const [regiuniMele, setRegiuniMele] = useState([])

  useEffect(() => {
    incarcaListaCoruri().then((c) => setCoruri(c.filter((x) => x.gestionez))).catch(() => setCoruri([]))
    incarcaEvenimente().then(setEvenimente).catch(() => setEvenimente([]))
    supabase.from('notificari').select('id, tip, cor_id, eveniment_id, text, citita, creat_la').order('creat_la', { ascending: false }).limit(4).then(({ data }) => setRecente(data || []))
    if (!esteAdmin) incarcaRegiuniMele(profil.id).then((r) => setRegiuniMele(r.map((x) => x.nume))).catch(() => {})
  }, [esteAdmin, profil.id])

  const ora = new Date().getHours()
  const salut = ora < 11 ? 'Bună dimineața' : ora < 18 ? 'Bună ziua' : 'Bună seara'
  const deRezolvat = (coruri || []).filter((x) => x.de_rezolvat)
  const faraDirijor = deRezolvat.filter((x) => x.de_rezolvat === 'fara_dirijor').length
  const viitoare = evenimente
    .filter((e) => !e.anulat && e.data && e.data >= azi() && (esteAdmin || !e.regiune_id || regiuniMele.includes(e.regiune)))
    .slice(0, 3)
  const text = (x) =>
    x.de_rezolvat === 'cerere'
      ? { t: `Cor „${x.denumire}” cere confirmare`, s: `Trimis ${formatData(x.trimis_la)}${x.dirijor ? ` · dirijor: ${x.dirijor}` : ''}` }
      : x.de_rezolvat === 'coristi'
        ? { t: `Cor „${x.denumire}” – ${x.coristi_noi} ${x.coristi_noi === 1 ? 'corist nou' : 'coriști noi'}`, s: 'Adăugați de dirijor, de verificat' }
        : { t: `Cor „${x.denumire}” nu are dirijor activ`, s: [x.judet, x.localitate].filter(Boolean).join(' · ') || 'De atribuit un dirijor' }

  return (
    <>
      <PageHeader
        titlu={`${salut}${profil?.prenume ? ', ' + profil.prenume : ''}`}
        text={`${etichetaRol(profil.rol)}${!esteAdmin && regiuniMele.length ? ` · ${regiuniMele.length === 1 ? 'regiunea' : 'regiunile'} ${regiuniMele.join(', ')}` : ''} · ce ai de făcut azi`}
      />
      <div className="ac-grila">
        <section className="card ac-card ac-8">
          <header className="ac-cap">
            <div>
              <h2>De rezolvat</h2>
              <div className="db-sub">{coruri === null ? 'Se încarcă…' : deRezolvat.length ? `${deRezolvat.length} ${deRezolvat.length === 1 ? 'lucru așteaptă' : 'lucruri așteaptă'} o decizie de la tine` : 'Nimic în așteptare'}</div>
            </div>
            {deRezolvat.length > 0 && <Link className="btn btn-small btn-outline" to="/platforma/coruri?vezi=de_rezolvat">Vezi toate</Link>}
          </header>
          {coruri !== null && deRezolvat.length === 0 && <p className="ac-gol">Toate cererile și corurile sunt la zi.</p>}
          <ul className="ac-lista">
            {deRezolvat.slice(0, 5).map((x) => {
              const tx = text(x)
              return (
                <li key={x.id}>
                  <div className="ac-txt"><strong>{tx.t}</strong><span>{tx.s}</span></div>
                  <span className={`st ${DE_REZOLVAT[x.de_rezolvat].clasa}`}>{DE_REZOLVAT[x.de_rezolvat].eticheta}</span>
                  <Link className="btn btn-small btn-outline" to={`/platforma/coruri/${x.id}`}>Deschide</Link>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="card ac-card ac-4">
          <header className="ac-cap">
            <div><h2>Următoarele evenimente</h2><div className="db-sub">din Calendar</div></div>
            <Link className="btn btn-small btn-outline" to="/platforma/evenimente">Calendar</Link>
          </header>
          {viitoare.length === 0 ? (
            <p className="ac-gol">Niciun eveniment programat{esteAdmin ? '' : ' în regiunea ta'}.</p>
          ) : (
            <ul className="db-ev">
              {viitoare.map((e) => {
                const [zi, luna] = dataScurta(e.data).split(' ')
                return (
                  <li key={e.id}>
                    <Link to={`/platforma/evenimente/${e.id}`}>
                      <span className="db-ev-zi"><b>{zi}</b><span>{luna}</span></span>
                      <span className="db-ev-txt">
                        <strong>{e.nume}</strong>
                        <span>{[ore(e), e.localitate, e.judet].filter(Boolean).join(' · ') || (e.tipuri || []).join(', ')}</span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card ac-card ac-8">
          <header className="ac-cap"><div><h2>Ce s-a întâmplat recent</h2><div className="db-sub">notificările tale</div></div></header>
          {recente.length === 0 ? (
            <p className="ac-gol">Nu ai notificări.</p>
          ) : (
            <ul className="ac-lista ac-recente">
              {recente.map((n) => {
                const unde = destinatie(n)
                const continut = <div className="ac-txt"><strong>{n.text}</strong></div>
                return (
                  <li key={n.id} className={n.citita ? '' : 'noua'}>
                    {unde ? <Link to={unde}>{continut}</Link> : continut}
                    <span className="db-sub">{formatDataOra(n.creat_la)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card ac-card ac-4">
          <header className="ac-cap"><h2>Scurtături</h2></header>
          <div className="ac-scurt">
            {esteAdmin && <Link className="btn btn-outline" to="/platforma/conturi">+ Invită un administrator</Link>}
            {faraDirijor > 0 && <Link className="btn btn-outline" to="/platforma/coruri?vezi=de_rezolvat">Coruri fără dirijor ({faraDirijor})</Link>}
            <Link className="btn btn-outline" to="/platforma/evenimente">{esteAdmin ? 'Calendar și sincronizare' : 'Calendar'}</Link>
            <Link className="btn btn-outline" to="/platforma/dashboard">Dashboard – statistici</Link>
          </div>
        </section>
      </div>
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
