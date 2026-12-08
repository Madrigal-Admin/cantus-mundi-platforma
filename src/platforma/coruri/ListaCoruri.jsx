import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { ACTIVITATE, DE_REZOLVAT, inRegiune, incarcaListaCoruri, incarcaRegiuni, mesajEroare } from '../../lib/admin.js'
import { STATUS_COR, formatData } from '../../lib/coruri.js'
import { incarcaListe, norm } from '../../lib/liste.js'
import { StatusCor } from './CoruriMele.jsx'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { BaraSegmente, Cifra } from '../lista/Grafice.jsx'

const CULORI_TIP = ['#c92e0d', '#e8826c', '#5d7fb8', '#9a948f', '#d9b8ad']
const optiuni = (lista) => (lista || []).map((v) => ({ valoare: v, eticheta: v }))

// Statusul afișat: activitatea pentru corurile confirmate; stadiul cererii pentru celelalte.
export function StatusLista({ r }) {
  if (r.status !== 'confirmat') return <StatusCor status={r.status} />
  const a = ACTIVITATE[r.activitate]
  return <span className={`st ${a.clasa}`}>{a.eticheta}</span>
}

async function editeaza(id, date) {
  const { error } = await supabase.rpc('editeaza_cor_admin', { p_id: id, p_date: date })
  return mesajEroare(error)
}

// „Coruri” pentru Admini: toate corurile trimise din țară, cu cele care cer acțiune marcate.
// Cererile de confirmare se rezolvă din fișa corului.
export default function ListaCoruri() {
  const { esteAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const [randuri, setRanduri] = useState(null)
  const [regiuni, setRegiuni] = useState([])
  const [liste, setListe] = useState({})
  const [eroare, setEroare] = useState('')
  const [regiune, setRegiune] = useState(esteAdmin ? 'toate' : 'mele')
  const [status, setStatus] = useState('toate')
  const [tip, setTip] = useState('toate')
  const [cautare, setCautare] = useState('')
  const doarDeRezolvat = params.get('vezi') === 'de_rezolvat'

  const incarca = useCallback(async () => {
    const c = await incarcaListaCoruri()
    setRanduri(c.map((r) => ({ ...r, atentie: Boolean(r.de_rezolvat) })))
  }, [])

  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni), incarcaListe().then(setListe)]).catch(() =>
      setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'),
    )
  }, [incarca])

  const dinRegiune = useMemo(() => (randuri || []).filter((r) => inRegiune(r, regiune)), [randuri, regiune])
  const deRezolvat = useMemo(() => (randuri || []).filter((r) => r.de_rezolvat), [randuri])

  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return dinRegiune.filter(
      (r) =>
        (!doarDeRezolvat || r.de_rezolvat) &&
        (status === 'toate' || (status === 'in_confirmare' ? r.status !== 'confirmat' : r.status === 'confirmat' && r.activitate === status)) &&
        (tip === 'toate' || r.tip_formatie === tip) &&
        (!q || norm(`${r.denumire} ${r.dirijor || ''} ${r.localitate || ''} ${r.judet || ''} ${r.institutie || ''}`).includes(q)),
    )
  }, [dinRegiune, doarDeRezolvat, status, tip, cautare])

  const confirmate = dinRegiune.filter((r) => r.status === 'confirmat')
  const tipuri = useMemo(() => {
    const m = new Map()
    for (const r of dinRegiune) m.set(r.tip_formatie || 'Nespecificat', (m.get(r.tip_formatie || 'Nespecificat') || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([eticheta, n], i) => ({ eticheta, n, culoare: CULORI_TIP[i % CULORI_TIP.length] }))
  }, [dinRegiune])

  const editabil = (r) => r.gestionez && r.status === 'confirmat'
  const coloane = [
    {
      id: 'denumire', eticheta: 'Nume cor', fixa: true,
      valoare: (r) => r.denumire,
      afis: (r) => (
        <span>
          <Link className="lk" to={`/platforma/coruri/${r.id}`}>{r.denumire}</Link>
          {r.de_rezolvat && r.de_rezolvat !== 'fara_dirijor' && <span className={`st ${DE_REZOLVAT[r.de_rezolvat].clasa} tl-semn`}>{DE_REZOLVAT[r.de_rezolvat].eticheta}{r.de_rezolvat === 'coristi' ? ` (${r.coristi_noi})` : ''}</span>}
        </span>
      ),
      edit: { poate: editabil, campuri: [{ cheie: 'denumire', eticheta: 'Nume cor' }], initial: (r) => ({ denumire: r.denumire }), salveaza: (r, v) => editeaza(r.id, v) },
    },
    {
      id: 'dirijor', eticheta: 'Dirijor', implicit: true,
      valoare: (r) => (r.dirijor_activ ? r.dirijor : null),
      afis: (r) =>
        r.dirijor_activ ? <Link className="lk" to={`/platforma/dirijori/${r.dirijor_id}`}>{r.dirijor}</Link> : <span className="st st-portocaliu">Fără dirijor</span>,
    },
    { id: 'nr_coristi', eticheta: 'Coriști', implicit: true, numeric: true, valoare: (r) => r.nr_coristi },
    { id: 'regiune', eticheta: 'Regiune', implicit: true, valoare: (r) => r.regiune },
    {
      id: 'judet', eticheta: 'Județ și localitate', implicit: true,
      valoare: (r) => [r.judet, r.localitate].filter(Boolean).join(' · ') || null,
    },
    {
      id: 'tip', eticheta: 'Tip cor', implicit: true,
      valoare: (r) => r.tip_formatie,
      edit: { poate: editabil, campuri: [{ cheie: 'tip_formatie', eticheta: 'Tip cor', optiuni: optiuni(liste.tip_formatie) }], initial: (r) => ({ tip_formatie: r.tip_formatie }), salveaza: (r, v) => editeaza(r.id, v) },
    },
    {
      id: 'status', eticheta: 'Status', implicit: true,
      valoare: (r) => (r.status === 'confirmat' ? ACTIVITATE[r.activitate].eticheta : STATUS_COR[r.status]?.eticheta),
      afis: (r) => <StatusLista r={r} />,
      edit: {
        poate: editabil,
        campuri: [{ cheie: 'activitate', eticheta: 'Status', optiuni: Object.entries(ACTIVITATE).map(([k, a]) => ({ valoare: k, eticheta: a.eticheta })) }],
        initial: (r) => ({ activitate: r.activitate }),
        salveaza: (r, v) => editeaza(r.id, v),
      },
    },
    { id: 'repertoriu', eticheta: 'Repertoriu', valoare: (r) => (r.repertoriu?.length ? [...r.repertoriu].sort().join(', ') : null) },
    { id: 'media_varsta', eticheta: 'Media de vârstă', numeric: true, valoare: (r) => (r.media_varsta === null ? null : Number(r.media_varsta)) },
    { id: 'structura', eticheta: 'Structură vocală', valoare: (r) => r.structura_vocala },
    { id: 'nivel', eticheta: 'Nivel', valoare: (r) => r.nivel },
    { id: 'mediu', eticheta: 'Mediu', valoare: (r) => r.mediu },
    { id: 'institutie', eticheta: 'Instituție', valoare: (r) => r.institutie },
    { id: 'trimis', eticheta: 'Trimis la', valoare: (r) => r.trimis_la, afis: (r) => formatData(r.trimis_la) || '—' },
    { id: 'decis', eticheta: 'Confirmat la', valoare: (r) => (r.status === 'confirmat' ? r.decis_la : null), afis: (r) => (r.status === 'confirmat' ? formatData(r.decis_la) : '—') },
  ]

  const numar = (k) => deRezolvat.filter((r) => r.de_rezolvat === k).length
  const comutaDeRezolvat = () => setParams(doarDeRezolvat ? {} : { vezi: 'de_rezolvat' }, { replace: true })

  return (
    <>
      <PageHeader titlu="Coruri" text="Toate corurile trimise, din toată țara. Click pe un cor deschide fișa lui; tot acolo se confirmă cererile." />
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!randuri && !eroare && <p className="muted">Se încarcă…</p>}
      {randuri && (
        <>
          {deRezolvat.length > 0 && (
            <div className="lc-atentie" role="status">
              <span>
                <strong>{deRezolvat.length === 1 ? 'Un cor cere' : `${deRezolvat.length} coruri cer`} acțiunea ta:</strong>{' '}
                {[
                  numar('cerere') && `${numar('cerere')} ${numar('cerere') === 1 ? 'cerere nouă' : 'cereri noi'}`,
                  numar('coristi') && `${numar('coristi')} cu coriști noi`,
                  numar('fara_dirijor') && `${numar('fara_dirijor')} fără dirijor`,
                ].filter(Boolean).join(' · ')}
              </span>
              <button type="button" className="btn btn-small btn-outline" onClick={comutaDeRezolvat}>{doarDeRezolvat ? 'Arată toate corurile' : 'Arată-le'}</button>
            </div>
          )}

          <section className="gr-rand" aria-label="Pe scurt">
            <Cifra eticheta="Total coruri" n={dinRegiune.length} sub={`${confirmate.length} confirmate · ${dinRegiune.length - confirmate.length} în confirmare`} />
            <BaraSegmente
              titlu="Corurile confirmate, după status"
              segmente={Object.entries(ACTIVITATE).map(([k, a]) => ({ eticheta: a.eticheta, culoare: a.culoare, n: confirmate.filter((r) => r.activitate === k).length }))}
            />
            <BaraSegmente titlu="Coruri după tip" segmente={tipuri} />
          </section>

          <div className="bara-filtre">
            <label>
              <span className="sr-only">Regiunea</span>
              <select value={regiune} onChange={(e) => setRegiune(e.target.value)}>
                {!esteAdmin && <option value="mele">Regiunile mele</option>}
                <option value="toate">Toate regiunile</option>
                {regiuni.map((r) => (
                  <option key={r.id} value={r.id}>{r.nume}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="toate">Toate statusurile</option>
                {Object.entries(ACTIVITATE).map(([k, a]) => (
                  <option key={k} value={k}>{a.eticheta}</option>
                ))}
                <option value="in_confirmare">În confirmare</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Tip cor</span>
              <select value={tip} onChange={(e) => setTip(e.target.value)}>
                <option value="toate">Toate tipurile</option>
                {(liste.tip_formatie || []).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută cor, dirijor, localitate" aria-label="Caută" />
            {deRezolvat.length > 0 && (
              <button type="button" className={`chip ${doarDeRezolvat ? 'on' : ''}`} onClick={comutaDeRezolvat}>De rezolvat ({deRezolvat.length})</button>
            )}
          </div>

          <TabelLista
            cheie="coruri"
            numeExport="coruri"
            coloane={coloane}
            randuri={vizibile}
            sortInitial={{ id: 'denumire', dir: 1 }}
            onSalvat={() => incarca().catch(() => setEroare('Lista nu s-a putut reîncărca.'))}
            gol="Niciun cor nu se potrivește filtrelor alese."
          />
          <p className="note">
            Statusul (activ / pasiv / inactiv) se pune deocamdată manual, din tabel sau din fișa corului. După ce vine calendarul,
            „activ” și „pasiv” se vor calcula din participarea la evenimente. Poți modifica doar corurile confirmate din regiunile tale.
          </p>
        </>
      )}
    </>
  )
}
