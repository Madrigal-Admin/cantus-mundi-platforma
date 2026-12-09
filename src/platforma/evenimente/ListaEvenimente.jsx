import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { incarcaRegiuni, mesajEroare, useZona } from '../../lib/admin.js'
import { formatDataOra } from '../../lib/coruri.js'
import { norm } from '../../lib/liste.js'
import { ETAPE, azi, dataScurta, etichetaEtapa, incarcaEvenimente, incarcaRezumat, ore, stareLegatura } from '../../lib/evenimente.js'
import { useDialog } from '../../components/Dialog.jsx'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { Cifra } from '../lista/Grafice.jsx'
import Filtre, { ComutatorZona, EticheteFiltre, aplicaFiltre, valoriInitiale } from '../lista/Filtre.jsx'
import { Etapa } from './Etape.jsx'

const TIPURI = ['Cantus Mundi', 'Symphonia Mundi', 'Academia de Dirijat', 'Forum Cantus Mundi']

// „Calendar” (Admin General și reprezentanți): evenimentele din HUB și etapa lor în Cantus.
// Datele evenimentului se schimbă doar în HUB; aici se setează participarea (pagina fiecărui eveniment).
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
    const [e, r, l] = await Promise.all([incarcaEvenimente(), incarcaRezumat(), stareLegatura()])
    setRanduri(e.map((x) => ({ ...x, z: r[x.id] || {} })))
    setLegatura(l)
  }, [])

  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni)]).catch(() => setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  // Reprezentantul pornește cu evenimentele regiunii lui, cele deschise și corurilor lui și cele fără regiune.
  const inZona = useMemo(
    () =>
      (randuri || []).filter(
        (r) => zona === 'tara' || !r.regiune_id || regiuniMeleIds.includes(r.regiune_id) || (r.z.regiuni || []).some((x) => regiuniMeleIds.includes(x)),
      ),
    [randuri, zona, regiuniMeleIds],
  )
  const schimbaZona = (z) => {
    setZona(z)
    if (filtre) setFiltre({ ...filtre, regiune: [] })
  }

  const cineSeteaza = useCallback(
    (r) => {
      if (r.z.e_national) return esteAdmin ? 'Național · setezi tu' : 'Național · Admin General'
      if (r.z.poate_seta && !esteAdmin) return `${r.regiune} · setezi tu`
      return `${r.regiune || '—'} · ${r.z.deschis_de || 'reprezentantul regiunii'}`
    },
    [esteAdmin],
  )

  const definitii = useMemo(() => {
    const judete = [...new Set(inZona.map((r) => r.judet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ro'))
    return [
      {
        id: 'perioada', eticheta: 'Perioadă', tip: 'alegere', gol: 'Toate',
        optiuni: [{ valoare: 'viitoare', eticheta: 'De acum înainte' }, { valoare: 'trecute', eticheta: 'Încheiate' }],
        test: (r, v) => (v === 'viitoare' ? !r.data || r.data >= azi() : r.data && r.data < azi()),
      },
      {
        id: 'etapa', eticheta: 'Etapă', tip: 'bife',
        optiuni: Object.keys(ETAPE).map((k) => ({ valoare: k, eticheta: ETAPE[k].eticheta })),
        test: (r, x) => r.z.etapa === x,
      },
      ...(zona === 'tara' ? [{ id: 'regiune', eticheta: 'Regiune', tip: 'bife', optiuni: regiuni.map((x) => ({ valoare: x.id, eticheta: x.nume })), test: (r, x) => r.regiune_id === x }] : []),
      { id: 'tip', eticheta: 'Tip eveniment', tip: 'bife', optiuni: TIPURI.map((t) => ({ valoare: t, eticheta: t })), test: (r, x) => (r.tipuri || []).includes(x) },
      { id: 'judet', eticheta: 'Județ', tip: 'alegere', gol: 'Toate județele', optiuni: judete.map((j) => ({ valoare: j, eticheta: j })), test: (r, v) => r.judet === v },
      { id: 'mele', eticheta: 'De setat de mine', tip: 'comutator', text: 'Doar cele pe care le setez eu', test: (r) => r.z.poate_seta },
      { id: 'anulate', eticheta: 'Anulate', tip: 'comutator', text: 'Ascunde anulatele', test: (r) => !r.anulat },
    ]
  }, [inZona, regiuni, zona])

  const valori = filtre || valoriInitiale(definitii, { perioada: 'viitoare' })
  const filtrate = useMemo(() => aplicaFiltre(inZona, definitii, valori), [inZona, definitii, valori])
  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return q ? filtrate.filter((r) => norm(`${r.nume} ${r.localitate || ''} ${r.judet || ''} ${r.locatie || ''} ${r.organizator || ''}`).includes(q)) : filtrate
  }, [filtrate, cautare])

  const viitoare = inZona.filter((r) => !r.anulat && (!r.data || r.data >= azi()))
  const deSetat = viitoare.filter((r) => r.z.etapa === 'nesetat' && r.z.poate_seta)
  const deschise = viitoare.filter((r) => r.z.etapa === 'inscrieri')
  const schimbate = inZona.filter((r) => r.z.data_anterioara && r.z.poate_seta)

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

  const actiune = (r) => {
    const mea = (r.z.regiuni || []).some((x) => regiuniMeleIds.includes(x))
    if (r.z.poate_seta && r.z.etapa === 'nesetat' && !r.anulat) return ['Setează', 'btn-primary']
    if (r.z.poate_seta) return ['Gestionează', 'btn-outline']
    if (mea && r.z.setat) return ['Corurile mele', 'btn-outline']
    return ['Vezi', 'btn-outline']
  }

  const coloane = [
    { id: 'data', eticheta: 'Data', fixa: true, valoare: (r) => r.data, afis: (r) => <span className="ev-data">{dataScurta(r.data)}</span> },
    {
      id: 'nume', eticheta: 'Eveniment', fixa: true,
      valoare: (r) => r.nume,
      afis: (r) => <Link className={`lk${r.anulat ? ' ev-taiat' : ''}`} to={`/platforma/evenimente/${r.id}`}>{r.nume}</Link>,
    },
    { id: 'loc', eticheta: 'Localitate și județ', implicit: true, valoare: (r) => [r.localitate, r.judet].filter(Boolean).join(' · ') || null },
    { id: 'cine', eticheta: 'Regiune · cine setează', implicit: true, valoare: (r) => cineSeteaza(r) },
    {
      id: 'etapa', eticheta: 'Etapă', implicit: true,
      valoare: (r) => etichetaEtapa(r.z.etapa, r.z.mod),
      afis: (r) => (
        <span className="ev-etapa">
          <Etapa cod={r.z.etapa} mod={r.z.mod} />
          {r.z.data_anterioara && r.z.poate_seta && <span className="st st-galben" title="Data s-a schimbat în HUB">dată nouă</span>}
          {r.z.setat && r.z.mod !== 'informativ' && <span className="meta">{r.z.nr_active}{r.z.max_coruri ? `/${r.z.max_coruri}` : ''}</span>}
        </span>
      ),
    },
    {
      id: 'act', eticheta: 'Acțiune', fixa: true, valoare: () => null,
      afis: (r) => {
        const [t, c] = actiune(r)
        return <Link className={`btn btn-small ${c}`} to={`/platforma/evenimente/${r.id}`}>{t}</Link>
      },
    },
    { id: 'tip', eticheta: 'Tip', valoare: (r) => (r.tipuri || []).join(', ') || null },
    { id: 'ora', eticheta: 'Ora', valoare: (r) => ore(r) || null },
    { id: 'regiune', eticheta: 'Regiune', valoare: (r) => r.regiune },
    { id: 'locatie', eticheta: 'Locație', valoare: (r) => r.locatie },
    { id: 'organizator', eticheta: 'Organizator', valoare: (r) => r.organizator },
    { id: 'actualizat', eticheta: 'Actualizat din HUB', valoare: (r) => r.actualizat_la, afis: (r) => formatDataOra(r.actualizat_la) },
  ]

  return (
    <>
      <PageHeader titlu="Calendar" text="Evenimentele vin din HUB. Tu le setezi: cum se participă, cine le vede și în ce etapă sunt.">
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
          <section className="ev-cifre" aria-label="Pe scurt">
            <Cifra eticheta="De setat de tine" n={deSetat.length} sub={deSetat.length ? 'încă nevăzute de dirijori' : 'nimic de setat'} />
            <Cifra eticheta="Înscrieri deschise" n={deschise.length} sub={`${deschise.reduce((s, r) => s + (r.z.nr_active || 0), 0)} înscrieri în total`} />
            <Cifra eticheta="Schimbate în HUB" n={schimbate.length} sub={schimbate.length ? 'data s-a modificat' : 'nicio schimbare'} />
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
            cheie="evenimente-v2"
            numeExport="evenimente"
            coloane={coloane}
            randuri={vizibile}
            sortInitial={{ id: 'data', dir: 1 }}
            gol={randuri.length === 0 ? 'Nu a venit încă niciun eveniment din HUB.' : 'Niciun eveniment nu se potrivește filtrelor alese.'}
          />
          <p className="note">
            Numele, data, locul și tipul se modifică doar în HUB și ajung aici automat. Un eveniment nou apare „De setat”;
            dirijorii îl văd abia după ce îl publici. Evenimentele naționale (Forum, Symphonia) le setează Adminul General.
          </p>
        </>
      )}
    </>
  )
}
