import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { incarcaRegiuni, mesajEroare, useZona } from '../../lib/admin.js'
import { formatDataOra } from '../../lib/coruri.js'
import { norm } from '../../lib/liste.js'
import { azi, dataScurta, incarcaEvenimente, ore, stareEveniment, stareLegatura } from '../../lib/evenimente.js'
import { useDialog } from '../../components/Dialog.jsx'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { Cifra } from '../lista/Grafice.jsx'
import Filtre, { ComutatorZona, EticheteFiltre, aplicaFiltre, valoriInitiale } from '../lista/Filtre.jsx'

const TIPURI = ['Cantus Mundi', 'Symphonia Mundi', 'Academia de Dirijat', 'Forum Cantus Mundi']

// „Calendar” (Admin General și reprezentanți): evenimentele primite din HUB.
// Nu se editează aici. Adminul General poate cere HUB-ului să retrimită tot („Sincronizează acum”).
export default function ListaEvenimente() {
  const { profil, esteAdmin } = useAuth()
  const { zona, setZona, regiuniMele, regiuniMeleIds, comutator } = useZona(profil, esteAdmin)
  const { anunta } = useDialog()
  const [randuri, setRanduri] = useState(null)
  const [regiuni, setRegiuni] = useState([])
  const [legatura, setLegatura] = useState(null)
  const [eroare, setEroare] = useState('')
  const [cautare, setCautare] = useState('')
  const [filtre, setFiltre] = useState(null)
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [e, l] = await Promise.all([incarcaEvenimente(), stareLegatura()])
    setRanduri(e)
    setLegatura(l)
  }, [])

  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni)]).catch(() => setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  // Reprezentantul pornește cu regiunea lui. Evenimentele fără județ (online, naționale) apar mereu.
  const inZona = useMemo(
    () => (randuri || []).filter((r) => zona === 'tara' || !r.regiune_id || regiuniMeleIds.includes(r.regiune_id)),
    [randuri, zona, regiuniMeleIds],
  )
  const schimbaZona = (z) => {
    setZona(z)
    if (filtre) setFiltre({ ...filtre, regiune: [] })
  }

  const definitii = useMemo(() => {
    const judete = [...new Set(inZona.map((r) => r.judet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ro'))
    return [
      {
        id: 'perioada', eticheta: 'Perioadă', tip: 'alegere', gol: 'Toate',
        optiuni: [{ valoare: 'viitoare', eticheta: 'De acum înainte' }, { valoare: 'trecute', eticheta: 'Încheiate' }],
        test: (r, v) => (v === 'viitoare' ? !r.data || r.data >= azi() : r.data && r.data < azi()),
      },
      ...(zona === 'tara' ? [{ id: 'regiune', eticheta: 'Regiune', tip: 'bife', optiuni: regiuni.map((x) => ({ valoare: x.id, eticheta: x.nume })), test: (r, x) => r.regiune_id === x }] : []),
      { id: 'tip', eticheta: 'Tip eveniment', tip: 'bife', optiuni: TIPURI.map((t) => ({ valoare: t, eticheta: t })), test: (r, x) => (r.tipuri || []).includes(x) },
      { id: 'judet', eticheta: 'Județ', tip: 'alegere', gol: 'Toate județele', optiuni: judete.map((j) => ({ valoare: j, eticheta: j })), test: (r, v) => r.judet === v },
      { id: 'anulate', eticheta: 'Anulate', tip: 'comutator', text: 'Ascunde anulatele', test: (r) => !r.anulat },
    ]
  }, [inZona, regiuni, zona])

  const valori = filtre || valoriInitiale(definitii, { perioada: 'viitoare' })
  const filtrate = useMemo(() => aplicaFiltre(inZona, definitii, valori), [inZona, definitii, valori])
  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return q ? filtrate.filter((r) => norm(`${r.nume} ${r.localitate || ''} ${r.judet || ''} ${r.locatie || ''} ${r.organizator || ''}`).includes(q)) : filtrate
  }, [filtrate, cautare])

  const viitoare = inZona.filter((r) => !r.anulat && r.data && r.data >= azi())
  const luna = azi().slice(0, 7)
  const anulate = inZona.filter((r) => r.anulat && r.data && r.data >= azi())

  async function sincronizeaza() {
    setOcupat(true)
    const { data, error } = await supabase.rpc('cere_sincronizare_hub')
    if (error) {
      setOcupat(false)
      anunta({ titlu: 'Sincronizarea nu a pornit', text: mesajEroare(error), ton: 'eroare' })
      return
    }
    // HUB-ul răspunde în câteva secunde; reîncărcăm lista după puțin timp.
    setTimeout(() => incarca().catch(() => {}).finally(() => setOcupat(false)), 6000)
    anunta({ titlu: 'Cerere trimisă', text: data })
  }

  const coloane = [
    { id: 'data', eticheta: 'Data', fixa: true, valoare: (r) => r.data, afis: (r) => <span className="ev-data">{dataScurta(r.data)}</span> },
    {
      id: 'nume', eticheta: 'Eveniment', fixa: true,
      valoare: (r) => r.nume,
      afis: (r) => <Link className={`lk${r.anulat ? ' ev-taiat' : ''}`} to={`/platforma/evenimente/${r.id}`} state={{ dinLista: true }}>{r.nume}</Link>,
    },
    { id: 'ora', eticheta: 'Ora', implicit: true, valoare: (r) => ore(r) || null },
    { id: 'tip', eticheta: 'Tip', implicit: true, valoare: (r) => (r.tipuri || []).join(', ') || null },
    { id: 'loc', eticheta: 'Localitate și județ', implicit: true, valoare: (r) => [r.localitate, r.judet].filter(Boolean).join(' · ') || null },
    { id: 'regiune', eticheta: 'Regiune', implicit: true, valoare: (r) => r.regiune },
    { id: 'status', eticheta: 'Status', implicit: true, valoare: (r) => stareEveniment(r).eticheta, afis: (r) => { const s = stareEveniment(r); return <span className={`st ${s.clasa}`}>{s.eticheta}</span> } },
    { id: 'locatie', eticheta: 'Locație', valoare: (r) => r.locatie },
    { id: 'organizator', eticheta: 'Organizator', valoare: (r) => r.organizator },
    { id: 'actualizat', eticheta: 'Actualizat din HUB', valoare: (r) => r.actualizat_la, afis: (r) => formatDataOra(r.actualizat_la) },
  ]

  return (
    <>
      <PageHeader
        titlu="Calendar"
        text={
          comutator && zona === 'mele'
            ? 'Evenimentele din regiunea ta și cele fără județ (naționale, online). Vin automat din calendarul HUB-ului Madrigal.'
            : 'Evenimentele Cantus Mundi, Symphonia Mundi, Academia de Dirijat și Forum Cantus Mundi, preluate automat din calendarul HUB-ului Madrigal.'
        }
      >
        {comutator && <ComutatorZona zona={zona} setZona={schimbaZona} regiuniMele={regiuniMele} />}
        {esteAdmin && (
          <button type="button" className="btn btn-small btn-outline" onClick={sincronizeaza} disabled={ocupat}>
            {ocupat ? 'Se sincronizează…' : 'Sincronizează acum'}
          </button>
        )}
      </PageHeader>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!randuri && !eroare && <p className="muted">Se încarcă…</p>}
      {randuri && (
        <>
          {anulate.length > 0 && (
            <div className="lc-atentie" role="status">
              <span>
                <strong>{anulate.length === 1 ? 'Un eveniment viitor a fost anulat' : `${anulate.length} evenimente viitoare au fost anulate`} în HUB.</strong> Rămân în listă, marcate, ca să știi ce s-a schimbat.
              </span>
            </div>
          )}
          <section className="gr-rand" aria-label="Pe scurt">
            <Cifra eticheta="Evenimente viitoare" n={viitoare.length} sub={`${viitoare.filter((r) => r.data.startsWith(luna)).length} în luna aceasta`} />
            <Cifra
              eticheta="Următorul eveniment"
              n={viitoare[0] ? dataScurta(viitoare[0].data) : '—'}
              sub={viitoare[0]?.nume || 'Nimic programat'}
            />
            <Cifra
              eticheta="Legătura cu HUB-ul"
              n={!legatura?.configurata ? 'neconfigurată' : legatura.ultima_primire ? 'activă' : 'în așteptare'}
              sub={legatura?.ultima_primire ? `ultima actualizare: ${formatDataOra(legatura.ultima_primire)}` : 'nu a venit încă nimic din HUB'}
            />
          </section>

          <div className="bara-filtre">
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută eveniment, localitate, locație" aria-label="Caută" />
            <Filtre definitii={definitii} valori={valori} setValori={setFiltre} rezultate={filtrate.length} substantiv={['eveniment', 'evenimente']} />
          </div>
          <EticheteFiltre definitii={definitii} valori={valori} setValori={setFiltre} />

          <TabelLista
            cheie="evenimente"
            numeExport="evenimente"
            coloane={coloane}
            randuri={vizibile}
            sortInitial={{ id: 'data', dir: 1 }}
            gol={randuri.length === 0 ? 'Nu a venit încă niciun eveniment din HUB.' : 'Niciun eveniment nu se potrivește filtrelor alese.'}
          />
          <p className="note">
            Evenimentele se modifică doar în HUB (nume, dată, loc, status, tip) și ajung aici automat, în câteva secunde.
            Un eveniment anulat sau șters în HUB nu dispare de aici: rămâne marcat „Anulat în HUB”, iar Adminii primesc o notificare.
          </p>
        </>
      )}
      <Outlet />
    </>
  )
}
