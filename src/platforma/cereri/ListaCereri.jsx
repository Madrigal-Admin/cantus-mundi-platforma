import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { STATUS_COR, formatData } from '../../lib/coruri.js'
import { incarcaZone, numeDirijor } from '../../lib/cereri.js'
import { norm } from '../../lib/liste.js'
import { StatusCor } from '../coruri/CoruriMele.jsx'
import { PageHeader, Tile } from '../pages.jsx'

const TABURI = ['in_asteptare', 'clarificari', 'confirmat', 'toate']
const ZECE_ZILE = 30 * 24 * 3600 * 1000

const initialeCor = (denumire) => denumire.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

// Pentru Admini: „Cereri de confirmat” (implicit cele în așteptare) și „Coruri” (implicit toate).
// Reprezentantul pornește cu regiunile lui; poate vedea și alte regiuni, doar în citire.
export default function ListaCereri({ mod }) {
  const { profil, esteAdmin } = useAuth()
  const [zone, setZone] = useState(null)
  const [coruri, setCoruri] = useState(null)
  const [eroare, setEroare] = useState('')
  const [tab, setTab] = useState(mod === 'cereri' ? 'in_asteptare' : 'toate')
  const [regiune, setRegiune] = useState(esteAdmin ? 'toate' : 'mele')
  const [cautare, setCautare] = useState('')

  useEffect(() => {
    Promise.all([
      incarcaZone(profil, esteAdmin),
      supabase
        .from('coruri')
        .select('id, denumire, tip_formatie, status, trimis_la, decis_la, judet_id, judete(nume, regiune_id), localitati(nume), localitate_text, coruri_dirijori(principal, profile(nume, prenume)), coristi(count)')
        .order('trimis_la', { ascending: false, nullsFirst: false }),
    ])
      .then(([z, c]) => {
        if (c.error) throw c.error
        setZone(z)
        setCoruri(c.data || [])
      })
      .catch(() => setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'))
  }, [profil, esteAdmin])

  const inRegiune = useMemo(() => {
    if (!coruri || !zone) return []
    return coruri.filter((c) =>
      regiune === 'toate' ? true : regiune === 'mele' ? zone.judeteMele.has(c.judet_id) : c.judete?.regiune_id === regiune,
    )
  }, [coruri, zone, regiune])

  // Cele patru cadrane de sus, calculate din corurile regiunii alese.
  const cifre = useMemo(() => {
    const acum = Date.now()
    const nr = (status) => inRegiune.filter((c) => c.status === status).length
    return {
      deConfirmat: nr('in_asteptare'),
      clarificari: nr('clarificari'),
      confirmate: inRegiune.filter((c) => c.status === 'confirmat' && c.decis_la && acum - new Date(c.decis_la).getTime() < ZECE_ZILE).length,
      toate: inRegiune.length,
    }
  }, [inRegiune])

  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return inRegiune.filter(
      (c) => (tab === 'toate' || c.status === tab) && (!q || norm(`${c.denumire} ${numeDirijor(c)} ${c.localitati?.nume || ''}`).includes(q)),
    )
  }, [inRegiune, tab, cautare])

  const titlu = mod === 'cereri' ? 'Cereri de confirmat' : 'Coruri'
  const text =
    mod === 'cereri'
      ? 'Corurile trimise de dirijori: confirmi sau ceri clarificări. Coriștii îi vezi doar în regiunile tale.'
      : 'Corurile trimise și confirmate, din toată țara.'

  return (
    <>
      <PageHeader titlu={titlu} text={text} />
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!coruri && !eroare && <p className="muted">Se încarcă…</p>}
      {coruri && zone && (
        <>
          {mod === 'cereri' && (
            <section className="pl-cards" aria-label="Pe scurt">
              <Tile la="/platforma/cereri" pic="clock" tip="warn" n={cifre.deConfirmat} eticheta="De confirmat" />
              <Tile la="/platforma/cereri" pic="msg" n={cifre.clarificari} eticheta="Clarificări cerute" />
              <Tile la="/platforma/coruri" pic="tick" tip="ok" n={cifre.confirmate} eticheta="Confirmate · 30 zile" />
              <Tile la="/platforma/coruri" pic="music" tip="gri" n={cifre.toate} eticheta="Coruri în regiune" />
            </section>
          )}
          <div className="bara-filtre">
            <label>
              <span className="sr-only">Regiunea</span>
              <select value={regiune} onChange={(e) => setRegiune(e.target.value)}>
                {!esteAdmin && <option value="mele">Regiunile mele</option>}
                <option value="toate">Toate regiunile</option>
                {zone.regiuni.map((r) => (
                  <option key={r.id} value={r.id}>{r.nume}{zone.regiuniMele.has(r.id) ? ' (a mea)' : ''}</option>
                ))}
              </select>
            </label>
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută cor, dirijor, localitate" aria-label="Caută" />
          </div>
          <div className="tabs" role="tablist">
            {TABURI.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {t === 'toate' ? 'Toate' : STATUS_COR[t].eticheta} ({t === 'toate' ? inRegiune.length : inRegiune.filter((c) => c.status === t).length})
              </button>
            ))}
          </div>
          {vizibile.length === 0 ? (
            <p className="muted">Nu există coruri în această categorie.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Cor</th><th>Dirijor</th><th>Localitate</th><th>Coriști</th><th>Trimis</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {vizibile.map((c) => {
                    const alMeu = zone.judeteMele.has(c.judet_id)
                    return (
                      <tr key={c.id}>
                        <td>
                          <div className="cor-cel">
                            <span className="cor-av" aria-hidden="true">{initialeCor(c.denumire)}</span>
                            <div>
                              <Link className="lk" to={`/platforma/cereri/${c.id}`}>{c.denumire}</Link>
                              <div className="meta">{c.tip_formatie}</div>
                            </div>
                          </div>
                        </td>
                        <td>{numeDirijor(c)}</td>
                        <td>{c.localitati?.nume || c.localitate_text || '—'}<div className="meta">{c.judete?.nume}{alMeu ? '' : ' · doar citire'}</div></td>
                        <td>{alMeu ? c.coristi?.[0]?.count ?? 0 : '—'}</td>
                        <td>{formatData(c.trimis_la) || '—'}</td>
                        <td><StatusCor status={c.status} /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
