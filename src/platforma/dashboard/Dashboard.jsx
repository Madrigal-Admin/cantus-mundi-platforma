import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { ACTIVITATE, incarcaListaCoruri, incarcaListaDirijori, incarcaRegiuni, useZona } from '../../lib/admin.js'
import { colator, incarcaListe } from '../../lib/liste.js'
import { PageHeader } from '../pages.jsx'
import Alege from '../../components/Alege.jsx'
import Filtre, { ComutatorZona, EticheteFiltre, aplicaFiltre, valoriInitiale } from '../lista/Filtre.jsx'
import { Bare, Card, Cerc, Coloane, Harta, Linii, ROSU } from './Grafice.jsx'
import { azi, dataScurta, incarcaEvenimente, ore } from '../../lib/evenimente.js'

const CULORI_TIP = [ROSU, '#e8826c', '#5d7fb8', '#9a948f', '#d9b8ad', '#c9a227']
const MARIMI = [
  ['sub 15', (n) => n < 15],
  ['15–25', (n) => n >= 15 && n <= 25],
  ['26–40', (n) => n >= 26 && n <= 40],
  ['peste 40', (n) => n > 40],
]
const zileInUrma = (data, zile) => data && Date.now() - new Date(data).getTime() <= zile * 864e5
const numar = (n) => (n ?? 0).toLocaleString('ro-RO')
const zecimal = (x) => (x === null || Number.isNaN(x) ? '—' : x.toFixed(1).replace('.', ','))

async function incarcaJudete() {
  const { data, error } = await supabase.from('judete').select('id, nume, abreviere, regiune_id')
  if (error) throw error
  return data || []
}
async function incarcaVarste() {
  const { data, error } = await supabase.rpc('statistici_coristi')
  if (error) throw error
  return data || []
}

// Dashboard pentru Admini: imaginea de ansamblu (coruri, dirijori, coriști), filtrabilă.
// Reprezentantul pornește din regiunea lui (comutatorul „Regiunea mea / Toată țara”).
// Click pe hartă, pe o regiune sau pe o legendă adaugă filtrul respectiv.
export default function Dashboard() {
  const { profil, esteAdmin } = useAuth()
  const { zona, setZona, regiuniMele, regiuniMeleIds, comutator } = useZona(profil, esteAdmin)
  const [date, setDate] = useState(null)
  const [eroare, setEroare] = useState('')
  const [filtre, setFiltre] = useState(null)
  const [an, setAn] = useState(String(new Date().getFullYear()))

  useEffect(() => {
    // Evenimentele vin din HUB; dacă nu se pot încărca, restul dashboardului merge oricum.
    Promise.all([incarcaListaCoruri(), incarcaListaDirijori(), incarcaVarste(), incarcaJudete(), incarcaRegiuni(), incarcaListe(), incarcaEvenimente().catch(() => [])])
      .then(([coruri, dirijori, varste, judete, regiuni, liste, evenimente]) => setDate({ coruri, dirijori, varste, judete, regiuni, liste, evenimente }))
      .catch(() => setEroare('Datele nu s-au putut încărca. Reîncarcă pagina.'))
  }, [])

  const judetDupaId = useMemo(() => new Map((date?.judete || []).map((j) => [j.id, j])), [date])
  const regiuneDupaId = useMemo(() => new Map((date?.regiuni || []).map((r) => [r.id, r.nume])), [date])

  const definitii = useMemo(() => {
    if (!date) return []
    const judete = date.judete
      .filter((j) => j.abreviere && (zona === 'tara' || regiuniMeleIds.includes(j.regiune_id)))
      .sort((a, b) => colator.compare(a.nume, b.nume))
    const opt = (lista) => (lista || []).map((v) => ({ valoare: v, eticheta: v }))
    return [
      ...(zona === 'tara'
        ? [{ id: 'regiune', eticheta: 'Regiune', tip: 'bife', optiuni: date.regiuni.map((r) => ({ valoare: r.id, eticheta: r.nume })), test: (r, x) => r.regiune_id === x }]
        : []),
      { id: 'judet', eticheta: 'Județ', tip: 'alegere', gol: 'Toate județele', optiuni: judete.map((j) => ({ valoare: j.abreviere, eticheta: j.nume })), test: (r, v) => judetDupaId.get(r.judet_id)?.abreviere === v },
      { id: 'status', eticheta: 'Status', tip: 'bife', optiuni: Object.entries(ACTIVITATE).map(([k, a]) => ({ valoare: k, eticheta: a.eticheta })), test: (r, x) => r.status === 'confirmat' && r.activitate === x },
      { id: 'tip', eticheta: 'Tip cor', tip: 'bife', optiuni: opt(date.liste.tip_formatie), test: (r, x) => r.tip_formatie === x },
      { id: 'mediu', eticheta: 'Mediu', tip: 'bife', optiuni: [{ valoare: 'urban', eticheta: 'Urban' }, { valoare: 'rural', eticheta: 'Rural' }], test: (r, x) => r.mediu === x },
    ]
  }, [date, zona, regiuniMeleIds, judetDupaId])

  const valori = filtre || valoriInitiale(definitii)
  const comuta = (id, x) => {
    const v = valori[id]
    setFiltre({ ...valori, [id]: Array.isArray(v) ? (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]) : v === x ? '' : x })
  }
  const schimbaZona = (z) => {
    setZona(z)
    setFiltre(null)
  }

  // Evenimentele urmează zona și filtrele de loc (regiune, județ). Cele fără județ (naționale, online) apar mereu.
  const ev = useMemo(() => {
    if (!date) return { viitoare: [], luna: 0, anulate: 0 }
    const loc = definitii.filter((d) => d.id === 'regiune' || d.id === 'judet')
    const toate = date.evenimente.filter((e) => e.data && e.data >= azi() && (zona === 'tara' || !e.regiune_id || regiuniMeleIds.includes(e.regiune_id)))
    const inLoc = [...aplicaFiltre(toate.filter((e) => e.regiune_id), loc, valori), ...toate.filter((e) => !e.regiune_id)].sort((a, b) => a.data.localeCompare(b.data))
    const viitoare = inLoc.filter((e) => !e.anulat)
    return { viitoare, luna: viitoare.filter((e) => e.data.startsWith(azi().slice(0, 7))).length, anulate: inLoc.length - viitoare.length }
  }, [date, definitii, valori, zona, regiuniMeleIds])

  // Corurile din zonă și după filtre; majoritatea graficelor folosesc doar corurile confirmate.
  const calcul = useMemo(() => {
    if (!date) return null
    const inZona = date.coruri.filter((r) => zona === 'tara' || r.gestionez)
    const coruri = aplicaFiltre(inZona, definitii, valori)
    const confirmate = coruri.filter((r) => r.status === 'confirmat')
    const ids = new Set(confirmate.map((r) => r.id))

    // Dirijorii urmează doar filtrele de loc (zonă, regiune, județ).
    const loc = definitii.filter((d) => d.id === 'regiune' || d.id === 'judet')
    const dirijori = aplicaFiltre(
      date.dirijori.filter((d) => zona === 'tara' || d.gestionez),
      loc,
      valori,
    )

    const varste = date.varste.filter((v) => ids.has(v.cor_id))
    const totalVarste = varste.reduce((s, v) => s + v.nr, 0)
    const sumaVarste = varste.reduce((s, v) => s + v.varsta * v.nr, 0)
    const sub16 = varste.filter((v) => v.varsta < 16).reduce((s, v) => s + v.nr, 0)
    const coloane = [['≤6', (a) => a <= 6], ...Array.from({ length: 12 }, (_, i) => [String(i + 7), (a) => a === i + 7]), ['19+', (a) => a >= 19]].map(([eticheta, test]) => ({
      eticheta,
      n: varste.filter((v) => test(v.varsta)).reduce((s, v) => s + v.nr, 0),
      culoare: eticheta === '19+' || Number(eticheta) >= 16 ? '#e8826c' : ROSU,
    }))

    const peJudet = {}
    for (const c of confirmate) {
      const cod = judetDupaId.get(c.judet_id)?.abreviere
      if (!cod) continue
      const j = (peJudet[cod] ||= { n: 0, coristi: 0, sumaVarsta: 0, cuVarsta: 0 })
      j.n += 1
      j.coristi += c.nr_coristi
      if (c.media_varsta !== null) {
        j.sumaVarsta += Number(c.media_varsta) * c.nr_coristi
        j.cuVarsta += c.nr_coristi
      }
    }
    const dirijoriPeJudet = {}
    for (const d of dirijori) {
      const cod = judetDupaId.get(d.judet_id)?.abreviere
      if (cod) dirijoriPeJudet[cod] = (dirijoriPeJudet[cod] || 0) + 1
    }

    const peRegiune = new Map()
    for (const c of confirmate) if (c.regiune_id) peRegiune.set(c.regiune_id, (peRegiune.get(c.regiune_id) || 0) + 1)
    const tipuri = new Map()
    for (const c of confirmate) tipuri.set(c.tip_formatie || 'Nespecificat', (tipuri.get(c.tip_formatie || 'Nespecificat') || 0) + 1)
    const repertoriu = new Map()
    for (const c of confirmate) for (const x of c.repertoriu || []) repertoriu.set(x, (repertoriu.get(x) || 0) + 1)

    const lunar = (camp, doarConfirmate) => {
      const v = Array(12).fill(0)
      for (const c of coruri) {
        if (doarConfirmate && c.status !== 'confirmat') continue
        const d = c[camp] && new Date(c[camp])
        if (d && String(d.getFullYear()) === an) v[d.getMonth()] += 1
      }
      return v
    }
    const ani = [...new Set([String(new Date().getFullYear()), ...coruri.flatMap((c) => [c.trimis_la, c.decis_la]).filter(Boolean).map((x) => String(new Date(x).getFullYear()))])].sort().reverse()

    return {
      coruri,
      confirmate,
      dirijori,
      totalVarste,
      noiCoristi: varste.reduce((s, v) => s + v.noi_30_zile, 0),
      media: totalVarste ? sumaVarste / totalVarste : null,
      sub16,
      coloane,
      peJudet,
      dirijoriPeJudet,
      regiuni: [...peRegiune.entries()].map(([id, n]) => ({ cheie: id, eticheta: regiuneDupaId.get(id) || '—', n })).sort((a, b) => b.n - a.n),
      tipuri: [...tipuri.entries()].sort((a, b) => b[1] - a[1]).map(([k, n], i) => ({ cheie: k, eticheta: k, n, culoare: CULORI_TIP[i % CULORI_TIP.length] })),
      repertoriu: [...repertoriu.entries()].map(([k, n]) => ({ cheie: k, eticheta: k, n })).sort((a, b) => b.n - a.n).slice(0, 7),
      trimise: lunar('trimis_la', false),
      decise: lunar('decis_la', true),
      ani,
      noi30: coruri.filter((x) => zileInUrma(x.trimis_la, 30)),
    }
  }, [date, zona, definitii, valori, judetDupaId, regiuneDupaId, an])

  if (eroare) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!calcul) return <p className="muted">Se încarcă…</p>

  const c = calcul
  const coristi = c.confirmate.reduce((s, x) => s + x.nr_coristi, 0)
  const urban = c.confirmate.filter((x) => x.mediu === 'urban').length
  const rural = c.confirmate.filter((x) => x.mediu === 'rural').length
  const toateJudetele = Object.entries(c.peJudet)
    .map(([cod, v]) => ({ cheie: cod, eticheta: date.judete.find((j) => j.abreviere === cod)?.nume || cod, n: v.n }))
    .sort((x, y) => y.n - x.n)
  const topJudete = toateJudetele.slice(0, 5)
  const stinse =
    zona === 'mele' ? new Set(date.judete.filter((j) => j.abreviere && !regiuniMeleIds.includes(j.regiune_id)).map((j) => j.abreviere)) : null
  const detaliiJudet = (cod) => {
    const j = date.judete.find((x) => x.abreviere === cod)
    const v = c.peJudet[cod]
    return {
      nume: j?.nume || cod,
      regiune: regiuneDupaId.get(j?.regiune_id),
      coruri: v?.n || 0,
      coristi: v?.coristi || 0,
      dirijori: c.dirijoriPeJudet[cod] || 0,
      media: v?.cuVarsta ? zecimal(v.sumaVarsta / v.cuVarsta) : '—',
    }
  }
  const unde = !comutator ? '' : zona === 'tara' ? ' · toată țara' : regiuniMele.length === 1 ? ` · regiunea ${regiuniMele[0]}` : ' · regiunile tale'

  return (
    <div className="db">
      <PageHeader titlu="Dashboard" text={`Imaginea de ansamblu: coruri, dirijori, coriști${unde}. Click pe hartă, pe o regiune sau pe o legendă filtrează tot ecranul.`}>
        <div className="db-actiuni">
          {comutator && <ComutatorZona zona={zona} setZona={schimbaZona} regiuniMele={regiuniMele} />}
          <Filtre definitii={definitii} valori={valori} setValori={setFiltre} rezultate={c.confirmate.length} substantiv={['cor confirmat', 'coruri confirmate']} />
          <button type="button" className="btn btn-outline db-pdf" onClick={() => window.print()}>Exportă PDF</button>
        </div>
      </PageHeader>
      <EticheteFiltre definitii={definitii} valori={valori} setValori={setFiltre} />
      <div className="db-tiparit-cap">Cantus Mundi · Dashboard{unde} · {new Date().toLocaleDateString('ro-RO')}</div>

      <div className="db-grila">
        <div className="db-cifre">
          <div className="card db-cifra"><span className="db-sub">Coruri confirmate</span><b>{numar(c.confirmate.length)}</b><span className="db-sub">din {numar(c.coruri.length)} trimise · <em>+{c.confirmate.filter((x) => zileInUrma(x.decis_la, 30)).length} în 30 zile</em></span></div>
          <div className="card db-cifra"><span className="db-sub">Dirijori activi</span><b>{numar(c.dirijori.filter((d) => d.activitate === 'activ').length)}</b><span className="db-sub">din {numar(c.dirijori.length)} cu cont</span></div>
          <div className="card db-cifra"><span className="db-sub">Coriști</span><b>{numar(coristi)}</b><span className="db-sub">{c.confirmate.length ? `${Math.round(coristi / c.confirmate.length)} pe cor` : '—'} · <em>+{numar(c.noiCoristi)} în 30 zile</em></span></div>
          <div className="card db-cifra"><span className="db-sub">Media de vârstă</span><b>{c.media === null ? '—' : `${zecimal(c.media)} ani`}</b><span className="db-sub">{c.totalVarste ? `${Math.round((c.sub16 / c.totalVarste) * 100)}% sub 16 ani` : '—'}</span></div>
          <div className="card db-cifra"><span className="db-sub">Coruri noi (30 zile)</span><b>{c.noi30.length}</b><span className="db-sub">{c.noi30.filter((x) => x.status === 'confirmat').length} confirmate</span></div>
          <Link to="/platforma/evenimente" className="card db-cifra db-cifra-leg">
            <span className="db-sub">Evenimente luna aceasta</span>
            <b>{ev.luna}</b>
            <span className="db-sub">{ev.viitoare[0] ? `următorul: ${dataScurta(ev.viitoare[0].data)}` : 'nimic programat'}</span>
          </Link>
        </div>

        <Card className="s6 h-mare" titlu="Coruri pe județe" sub={zona === 'mele' ? 'Corurile confirmate din regiunea ta · culoarea = câte coruri' : 'Corurile confirmate · culoarea = câte coruri'}>
          <div className="db-harta-rand">
            <Harta valori={c.peJudet} stinse={stinse} ales={valori.judet} onAlege={(cod) => !stinse?.has(cod) && comuta('judet', cod)} detalii={detaliiJudet} />
            <div className="db-harta-top">
              <div className="db-sub">Top județe</div>
              <Bare
                randuri={topJudete}
                ales={valori.judet ? [valori.judet] : []}
                onAlege={(cod) => comuta('judet', cod)}
                gol="Încă nu sunt coruri confirmate."
              />
            </div>
          </div>
        </Card>
        {zona === 'tara' ? (
          <Card className="s3 h-mare lat" titlu="Coruri pe regiuni" sub="Click = filtrează">
            <Bare randuri={c.regiuni} ales={valori.regiune || []} onAlege={(id) => comuta('regiune', id)} />
          </Card>
        ) : (
          <Card className="s3 h-mare lat" titlu="Coruri pe județe" sub="Regiunea ta · click = filtrează">
            <Bare randuri={toateJudetele} ales={valori.judet ? [valori.judet] : []} onAlege={(cod) => comuta('judet', cod)} />
          </Card>
        )}

        <Card className="s3 h-mare lat" titlu="Status coruri" sub="Activ / pasiv / inactiv">
          <Cerc
            segmente={Object.entries(ACTIVITATE).map(([k, a]) => ({ cheie: k, eticheta: a.eticheta, culoare: a.culoare, n: c.confirmate.filter((x) => x.activitate === k).length }))}
            centru={c.confirmate.length}
            subCentru="coruri"
            ales={valori.status}
            onAlege={(k) => comuta('status', k)}
          />
        </Card>
        <Card className="s3 h-mic" titlu="Tip cor" sub="Corurile confirmate · click = filtrează">
          <Bare randuri={c.tipuri} ales={valori.tip || []} onAlege={(k) => k !== 'Nespecificat' && comuta('tip', k)} />
        </Card>
        <Card className="s3 h-mic" titlu="Mediu și mărime" sub="Urban / rural · coriști pe cor">
          {c.confirmate.length ? (
            <>
              <div className="db-mediu">
                {urban > 0 && (
                  <button type="button" style={{ width: `${(urban / (urban + rural || 1)) * 100}%`, background: ROSU }} onClick={() => comuta('mediu', 'urban')} title="Click = filtrează">
                    Urban {Math.round((urban / (urban + rural || 1)) * 100)}%
                  </button>
                )}
                {rural > 0 && (
                  <button type="button" style={{ flex: 1, background: '#e8826c' }} onClick={() => comuta('mediu', 'rural')} title="Click = filtrează">
                    Rural {Math.round((rural / (urban + rural || 1)) * 100)}%
                  </button>
                )}
              </div>
              <div className="db-sub db-mic-titlu">Coriști pe cor</div>
              <div className="db-marimi">
                {MARIMI.map(([t, test]) => (
                  <div key={t}><b>{c.confirmate.filter((x) => test(x.nr_coristi)).length}</b><span className="db-sub">{t}</span></div>
                ))}
              </div>
            </>
          ) : (
            <p className="muted">Încă nu sunt coruri confirmate.</p>
          )}
        </Card>

        <Card className="s3 h-mic" titlu="Coriști pe vârste" sub={`${numar(c.totalVarste)} coriști · media ${c.media === null ? '—' : `${zecimal(c.media)} ani`}`}>
          <div className="db-sub db-leg-varste">
            <span><i style={{ background: ROSU }} /> sub 16 (acord părinte)</span>
            <span><i style={{ background: '#e8826c' }} /> 16+</span>
          </div>
          <Coloane coloane={c.coloane} />
        </Card>
        <Card className="s3 h-mic" titlu="Repertoriu" sub="Un cor poate avea mai multe">
          <Bare randuri={c.repertoriu} />
        </Card>

        <Card
          className="s4 h-mediu"
          titlu="Coruri noi pe lună"
          sub="Trimise vs. confirmate"
          dreapta={<Alege className="alege-mic" ariaLabel="Anul" value={an} onChange={setAn} optiuni={c.ani.map((x) => ({ valoare: x, eticheta: x }))} />}
        >
          <Linii serii={[{ eticheta: 'trimise', valori: c.trimise, culoare: ROSU }, { eticheta: 'confirmate', valori: c.decise, culoare: '#2f8f5b', punctat: true }]} />
        </Card>
        <Card
          className="s5 h-mediu"
          titlu="Evenimente următoare"
          sub={`${ev.viitoare.length} programate · ${ev.luna} în luna aceasta${ev.anulate ? ` · ${ev.anulate} anulate în HUB` : ''}`}
          dreapta={<Link className="btn btn-small btn-outline" to="/platforma/evenimente">Calendar</Link>}
        >
          {ev.viitoare.length === 0 ? (
            <div className="db-gol">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg>
              <p>Niciun eveniment programat în zona aleasă. Evenimentele apar aici automat, din calendarul HUB-ului. Înscrierile și prezența vin în etapa următoare.</p>
            </div>
          ) : (
            <ul className="db-ev">
              {ev.viitoare.slice(0, 3).map((e) => {
                const [zi, luna] = dataScurta(e.data).split(' ')
                return (
                  <li key={e.id}>
                    <Link to={`/platforma/evenimente/${e.id}`}>
                      <span className="db-ev-zi"><b>{zi}</b><span>{luna}</span></span>
                      <span className="db-ev-txt">
                        <strong>{e.nume}</strong>
                        <span>{[ore(e), e.localitate, e.judet].filter(Boolean).join(' · ') || (e.tipuri || []).join(', ')}</span>
                      </span>
                      <span className="st st-albastru">{(e.tipuri || [])[0] || 'Eveniment'}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card className="s3 h-mediu lat" titlu="Acorduri GDPR" sub="Coriști confirmați" dreapta={<span className="st st-galben">vine cu etapa GDPR</span>}>
          <div className="db-gol">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 14l2 2 4-4" /></svg>
            <p>Aici apare procentul acordurilor semnate (sub 16 ani prin părinte, 16+ direct) și câți coriști nu pot fi încă înscriși la evenimente.</p>
          </div>
        </Card>
      </div>
    </div>
  )
}
