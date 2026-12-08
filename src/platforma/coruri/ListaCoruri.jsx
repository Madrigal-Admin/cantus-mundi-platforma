import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { ACTIVITATE, DE_REZOLVAT, incarcaListaCoruri, incarcaRegiuni, mesajEroare, useZona } from '../../lib/admin.js'
import { STATUS_COR, formatData } from '../../lib/coruri.js'
import { incarcaListe, norm } from '../../lib/liste.js'
import { StatusCor } from './CoruriMele.jsx'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { BaraSegmente, Cifra } from '../lista/Grafice.jsx'
import Filtre, { ComutatorZona, EticheteFiltre, aplicaFiltre, valoriInitiale } from '../lista/Filtre.jsx'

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
  const { profil, esteAdmin } = useAuth()
  const { zona, setZona, regiuniMele, comutator } = useZona(profil, esteAdmin)
  const [params] = useSearchParams()
  const [randuri, setRanduri] = useState(null)
  const [regiuni, setRegiuni] = useState([])
  const [liste, setListe] = useState({})
  const [eroare, setEroare] = useState('')
  const [cautare, setCautare] = useState('')
  const [filtre, setFiltre] = useState(null)

  const incarca = useCallback(async () => {
    const c = await incarcaListaCoruri()
    setRanduri(c.map((r) => ({ ...r, atentie: Boolean(r.de_rezolvat) })))
  }, [])

  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni), incarcaListe().then(setListe)]).catch(() =>
      setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'),
    )
  }, [incarca])

  // Zona: reprezentantul vede implicit doar regiunea lui; „Toată țara” arată și restul, doar în citire.
  const inZona = useMemo(
    () => (randuri || []).filter((r) => zona === 'tara' || r.gestionez).map((r) => ({ ...r, doarCitire: !r.gestionez })),
    [randuri, zona],
  )
  const schimbaZona = (z) => {
    setZona(z)
    if (filtre) setFiltre({ ...filtre, regiune: [] })
  }

  const definitii = useMemo(() => {
    const judete = [...new Set(inZona.map((r) => r.judet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ro'))
    // Filtrul „Regiune” are sens doar când vezi toată țara.
    const regiune = { id: 'regiune', eticheta: 'Regiune', tip: 'bife', optiuni: regiuni.map((x) => ({ valoare: x.id, eticheta: x.nume })), test: (r, x) => r.regiune_id === x }
    return [
      ...(zona === 'tara' ? [regiune] : []),
      {
        id: 'status', eticheta: 'Status', tip: 'bife',
        optiuni: [...Object.entries(ACTIVITATE).map(([k, a]) => ({ valoare: k, eticheta: a.eticheta })), { valoare: 'in_confirmare', eticheta: 'În confirmare' }],
        test: (r, x) => (x === 'in_confirmare' ? r.status !== 'confirmat' : r.status === 'confirmat' && r.activitate === x),
      },
      { id: 'tip', eticheta: 'Tip cor', tip: 'bife', optiuni: optiuni(liste.tip_formatie), test: (r, x) => r.tip_formatie === x },
      { id: 'judet', eticheta: 'Județ', tip: 'alegere', gol: 'Toate județele', optiuni: judete.map((j) => ({ valoare: j, eticheta: j })), test: (r, v) => r.judet === v },
      { id: 'repertoriu', eticheta: 'Repertoriu', tip: 'alegere', optiuni: optiuni(liste.repertoriu), test: (r, v) => (r.repertoriu || []).includes(v) },
      { id: 'coristi', eticheta: 'Număr de coriști', tip: 'interval', numar: (r) => r.nr_coristi },
      { id: 'media', eticheta: 'Media de vârstă', tip: 'interval', numar: (r) => (r.media_varsta === null ? null : Number(r.media_varsta)) },
      { id: 'de_rezolvat', eticheta: 'De rezolvat', tip: 'comutator', text: 'Cer acțiunea mea', test: (r) => Boolean(r.de_rezolvat) },
      { id: 'fara_dirijor', eticheta: 'Fără dirijor', tip: 'comutator', text: 'Fără dirijor activ', test: (r) => !r.dirijor_activ },
    ]
  }, [inZona, regiuni, liste, zona])

  // Filtrele de la început: reprezentantul pornește cu regiunile lui; „?vezi=de_rezolvat” (de pe Acasă) arată doar ce cere acțiune.
  const valori = filtre || valoriInitiale(definitii, { de_rezolvat: params.get('vezi') === 'de_rezolvat' })
  const filtrate = useMemo(() => aplicaFiltre(inZona, definitii, valori), [inZona, definitii, valori])
  const deRezolvat = useMemo(() => (randuri || []).filter((r) => r.de_rezolvat), [randuri])
  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return q ? filtrate.filter((r) => norm(`${r.denumire} ${r.dirijor || ''} ${r.localitate || ''} ${r.judet || ''} ${r.institutie || ''}`).includes(q)) : filtrate
  }, [filtrate, cautare])

  const confirmate = filtrate.filter((r) => r.status === 'confirmat')
  const tipuri = useMemo(() => {
    const m = new Map()
    for (const r of filtrate) m.set(r.tip_formatie || 'Nespecificat', (m.get(r.tip_formatie || 'Nespecificat') || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([eticheta, n], i) => ({ eticheta, n, culoare: CULORI_TIP[i % CULORI_TIP.length] }))
  }, [filtrate])

  const editabil = (r) => r.gestionez && r.status === 'confirmat'
  const coloane = [
    {
      id: 'denumire', eticheta: 'Nume cor', fixa: true,
      valoare: (r) => r.denumire,
      afis: (r) => (
        <span>
          <Link className="lk" to={`/platforma/coruri/${r.id}`} state={{ dinLista: true }}>{r.denumire}</Link>
          {r.de_rezolvat && r.de_rezolvat !== 'fara_dirijor' && <span className={`st ${DE_REZOLVAT[r.de_rezolvat].clasa} tl-semn`}>{DE_REZOLVAT[r.de_rezolvat].eticheta}{r.de_rezolvat === 'coristi' ? ` (${r.coristi_noi})` : ''}</span>}
          {r.doarCitire && <span className="tl-citire-semn">doar citire</span>}
        </span>
      ),
      edit: { poate: editabil, campuri: [{ cheie: 'denumire', eticheta: 'Nume cor' }], initial: (r) => ({ denumire: r.denumire }), salveaza: (r, v) => editeaza(r.id, v) },
    },
    {
      id: 'dirijor', eticheta: 'Dirijor', implicit: true,
      valoare: (r) => (r.dirijor_activ ? r.dirijor : null),
      afis: (r) =>
        r.dirijor_activ ? <Link className="lk" to={`/platforma/dirijori/${r.dirijor_id}`} state={{ dinLista: true }}>{r.dirijor}</Link> : <span className="st st-portocaliu">Fără dirijor</span>,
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
  const doarDeRezolvat = valori.de_rezolvat
  const comutaDeRezolvat = () => {
    if (!doarDeRezolvat && zona === 'tara') setZona('mele')
    setFiltre({ ...valori, de_rezolvat: !doarDeRezolvat })
  }

  return (
    <>
      <PageHeader
        titlu="Coruri"
        text={
          !comutator
            ? 'Toate corurile trimise, din toată țara. Click pe un cor deschide fișa lui; tot acolo se confirmă cererile.'
            : zona === 'mele'
              ? 'Corurile din regiunea ta. Doar aici poți confirma și modifica. Click pe un cor deschide fișa lui.'
              : 'Toate corurile din țară. În afara regiunii tale poți doar să vezi.'
        }
      >
        {comutator && <ComutatorZona zona={zona} setZona={schimbaZona} regiuniMele={regiuniMele} />}
      </PageHeader>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!randuri && !eroare && <p className="muted">Se încarcă…</p>}
      {randuri && (
        <>
          {deRezolvat.length > 0 && (
            <div className="lc-atentie" role="status">
              <span>
                <strong>
                  {deRezolvat.length === 1 ? 'Un cor' : `${deRezolvat.length} coruri`}
                  {comutator && regiuniMele.length === 1 ? ` din ${regiuniMele[0]}` : comutator ? ' din regiunile tale' : ''} {deRezolvat.length === 1 ? 'cere' : 'cer'} acțiunea ta:
                </strong>{' '}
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
            <Cifra eticheta="Total coruri" n={filtrate.length} sub={`${confirmate.length} confirmate · ${filtrate.length - confirmate.length} în confirmare`} />
            <BaraSegmente
              titlu="Corurile confirmate, după status"
              segmente={Object.entries(ACTIVITATE).map(([k, a]) => ({ eticheta: a.eticheta, culoare: a.culoare, n: confirmate.filter((r) => r.activitate === k).length }))}
            />
            <BaraSegmente titlu="Coruri după tip" segmente={tipuri} />
          </section>

          <div className="bara-filtre">
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută cor, dirijor, localitate" aria-label="Caută" />
            <Filtre definitii={definitii} valori={valori} setValori={setFiltre} rezultate={filtrate.length} substantiv={['cor', 'coruri']} />
          </div>
          <EticheteFiltre definitii={definitii} valori={valori} setValori={setFiltre} />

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
      {/* Fișa corului se deschide peste listă (ruta /platforma/coruri/:id). */}
      <Outlet context={{ reincarcaLista: () => incarca().catch(() => {}) }} />
    </>
  )
}
