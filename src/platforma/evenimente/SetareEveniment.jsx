import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { incarcaRegiuni, mesajEroare } from '../../lib/admin.js'
import { colator, incarcaListe } from '../../lib/liste.js'
import { formatDataOra } from '../../lib/coruri.js'
import { MODURI, dataScurta, estimeaza, incarcaReprezentanti, loc, ore } from '../../lib/evenimente.js'
import { Fisa, useDialog } from '../../components/Dialog.jsx'
import { Cronologie } from './Etape.jsx'

// Setarea unui eveniment, în 4 pași (macheta „Setarea evenimentelor”, 9 dec. 2026):
// 1 modul de participare (+ jurizare și juriu) · 2 cine vede evenimentul (piramidă + estimare) ·
// 3 plafoane și termene · 4 etape și publicare. Totul se salvează o dată, prin salveaza_setari_eveniment.

const PASI = ['Mod de participare', 'Cine vede evenimentul', 'Plafoane și termene', 'Etape și publicare']
const ACTIVITATI = [['activ', 'Activ'], ['pasiv', 'Pasiv'], ['inactiv', 'Inactiv']]
const MEDII = [['urban', 'Urban'], ['rural', 'Rural']]
const txt = (v) => (v === null || v === undefined ? '' : String(v))
const nrSauNull = (v) => (String(v ?? '').trim() === '' ? null : Number(String(v).replace(',', '.')))

function initial(e, z, s) {
  const c = s?.criterii || {}
  const gazda = z.regiune_gazda && !z.e_national ? [z.regiune_gazda] : []
  return {
    mod: s?.mod || ((e.tipuri || []).includes('Academia de Dirijat') ? 'dirijori' : 'inscrieri'),
    descriere: s?.descriere || '',
    jurizare: s?.jurizare || false,
    juriu: s?.juriu || [],
    note_pana_la: s?.note_pana_la || '',
    criterii: {
      regiuni: c.regiuni || gazda,
      judete: c.judete || [],
      tipuri: c.tipuri || [],
      activitate: c.activitate || [],
      mediu: c.mediu || [],
      repertoriu: c.repertoriu || [],
      coristi_min: txt(c.coristi_min), coristi_max: txt(c.coristi_max),
      varsta_min: txt(c.varsta_min), varsta_max: txt(c.varsta_max),
    },
    max_coruri: txt(s?.max_coruri), max_coristi_cor: txt(s?.max_coristi_cor), max_coristi_total: txt(s?.max_coristi_total),
    inchide_la_plafon: s ? s.inchide_la_plafon : true,
    inscrieri_de_la: s?.inscrieri_de_la || '', inscrieri_pana_la: s?.inscrieri_pana_la || '', confirmari_pana_la: s?.confirmari_pana_la || '',
    publicare: s ? 'pastreaza' : 'nu',
    publicare_la: '',
  }
}

const criteriiCurate = (c) => ({
  ...c,
  coristi_min: nrSauNull(c.coristi_min), coristi_max: nrSauNull(c.coristi_max),
  varsta_min: nrSauNull(c.varsta_min), varsta_max: nrSauNull(c.varsta_max),
})

function Chip({ on, blocat, onClick, children, sub }) {
  return (
    <button type="button" className={`ev-chip${on ? ' on' : ''}${blocat ? ' blocat' : ''}`} aria-pressed={on} disabled={blocat} onClick={onClick} title={blocat ? 'Regiunea gazdă rămâne mereu bifată' : undefined}>
      <span className="ev-chip-b" aria-hidden="true">{on ? '✓' : ''}</span>
      {children}
      {sub !== undefined && <small>{sub}</small>}
    </button>
  )
}

function Comutator({ on, onChange, children }) {
  return (
    <label className="ev-tg-rand">
      <span>{children}</span>
      <input type="checkbox" role="switch" className="ev-tg" checked={on} onChange={(ev) => onChange(ev.target.checked)} />
    </label>
  )
}

function Camp({ eticheta, children, hint }) {
  return (
    <label className="ev-camp">
      <span>{eticheta}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  )
}

export default function SetareEveniment({ eveniment: e, rezumat: z, setari: s, onInchide, onSalvat }) {
  const { anunta } = useDialog()
  const [pas, setPas] = useState(0)
  const [f, setF] = useState(() => initial(e, z, s))
  const [regiuni, setRegiuni] = useState([])
  const [judete, setJudete] = useState([])
  const [liste, setListe] = useState({})
  const [reps, setReps] = useState([])
  const [estimare, setEstimare] = useState(null)
  const [veziCoruri, setVeziCoruri] = useState(false)
  const [ocupat, setOcupat] = useState(false)

  useEffect(() => {
    incarcaRegiuni().then(setRegiuni).catch(() => {})
    supabase.from('judete').select('id, nume, regiune_id').then(({ data }) => setJudete((data || []).sort((a, b) => colator.compare(a.nume, b.nume))))
    incarcaListe().then(setListe).catch(() => {})
    incarcaReprezentanti().then((r) => setReps(r.sort((a, b) => colator.compare(a.nume, b.nume)))).catch(() => {})
  }, [])

  // Estimarea se recalculează la fiecare schimbare de criteriu (cu o mică pauză).
  const cheieCriterii = JSON.stringify(f.criterii)
  useEffect(() => {
    const t = setTimeout(() => {
      estimeaza(criteriiCurate(JSON.parse(cheieCriterii))).then(setEstimare).catch(() => setEstimare(null))
    }, 300)
    return () => clearTimeout(t)
  }, [cheieCriterii])

  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const setC = (k) => (v) => setF((x) => ({ ...x, criterii: { ...x.criterii, [k]: v } }))
  const comuta = (lista, v) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v])
  const gazdaBlocata = z.regiune_gazda && !z.e_national ? z.regiune_gazda : null
  const cuInscrieri = f.mod === 'inscrieri' || f.mod === 'dirijori'

  const judeteVizibile = useMemo(
    () => judete.filter((j) => j.regiune_id && (f.criterii.regiuni.length === 0 || f.criterii.regiuni.includes(j.regiune_id))),
    [judete, f.criterii.regiuni],
  )
  const numarPe = (cheie) => {
    const m = {}
    for (const r of estimare || []) m[r[cheie]] = (m[r[cheie]] || 0) + 1
    return m
  }
  const nrRegiune = useMemo(() => numarPe('regiune_id'), [estimare]) // eslint-disable-line react-hooks/exhaustive-deps
  const nrJudet = useMemo(() => numarPe('judet_id'), [estimare]) // eslint-disable-line react-hooks/exhaustive-deps

  const palnie = estimare
    ? [
        ['Țară', estimare.length],
        ['① Regiuni', estimare.filter((r) => r.n1).length],
        ['② Județe', estimare.filter((r) => r.n2).length],
        ['③ Tip', estimare.filter((r) => r.n3).length],
        ['④ Detalii', estimare.filter((r) => r.n4).length],
      ]
    : []
  const potrivite = (estimare || []).filter((r) => r.n4)
  const dirijoriActivi = potrivite.filter((r) => r.dirijor_activ).length

  // Când schimbi regiunile, județele din afara lor se scot singure.
  function schimbaRegiune(id) {
    const reg = comuta(f.criterii.regiuni, id)
    const judPastrate = f.criterii.judete.filter((j) => {
      const r = judete.find((x) => x.id === j)?.regiune_id
      return reg.length === 0 || reg.includes(r)
    })
    setF((x) => ({ ...x, criterii: { ...x.criterii, regiuni: reg, judete: judPastrate } }))
  }

  // „Salvează ciorna” nu schimbă publicarea; doar butonul de la pasul 4 aplică alegerea de acolo.
  async function salveaza(ciorna) {
    setOcupat(true)
    const publicare = ciorna ? (s ? 'pastreaza' : 'nu') : f.publicare
    const p = {
      ...f,
      publicare,
      criterii: criteriiCurate(f.criterii),
      publicare_la: publicare === 'programat' && f.publicare_la ? new Date(f.publicare_la).toISOString() : null,
    }
    const { error } = await supabase.rpc('salveaza_setari_eveniment', { p_ev: e.id, p })
    setOcupat(false)
    if (error) {
      anunta({ titlu: 'Setările nu s-au salvat', text: mesajEroare(error), ton: 'eroare' })
      return
    }
    onSalvat(publicare === 'acum' && !(s?.publicare_la && new Date(s.publicare_la) <= new Date()) ? 'Evenimentul a fost publicat. Dirijorii vizați au primit o notificare.' : 'Setările au fost salvate.')
  }

  const publicat = s?.publicare_la && new Date(s.publicare_la) <= new Date()
  const programat = s?.publicare_la && !publicat
  const optiuniPublicare = publicat
    ? [
        ['pastreaza', 'Rămâne publicat', `Publicat din ${formatDataOra(s.publicare_la)}. Dirijorii vizați îl văd în Calendar.`],
        ['nu', 'Ascunde din nou', 'Doar cât nu există coruri înscrise sau asignate.'],
      ]
    : [
        ...(programat ? [['pastreaza', 'Păstrează programarea', `Devine vizibil la ${formatDataOra(s.publicare_la)} (fără notificare).`]] : []),
        ['nu', 'Rămâne în pregătire', 'Salvezi setările. Dirijorii nu văd nimic încă.'],
        ['acum', 'Publică acum', f.mod === 'asignare' ? 'Dirijorii corurilor alese primesc o notificare.' : f.mod === 'inscrieri' ? `Cei ${dirijoriActivi} dirijori vizați primesc o notificare.` : 'Dirijorii din regiunile alese primesc o notificare.'],
        ['programat', 'Programează publicarea', 'Alegi data și ora; atunci evenimentul devine vizibil în Calendar (fără notificare).'],
      ]

  const corp = [
    // ---------- 1. Mod ----------
    <>
      <h3 className="ev-pas-t">Cum participă corurile?</h3>
      <p className="hint">Evenimentul vine din HUB cu data, locul și tipul. Aici alegi doar partea de participare.</p>
      <div className="ev-moduri" role="radiogroup" aria-label="Mod de participare">
        {Object.entries(MODURI).map(([k, m]) => (
          <button key={k} type="button" role="radio" aria-checked={f.mod === k} className={`ev-mod${f.mod === k ? ' on' : ''}`} onClick={() => set('mod')(k)}>
            <span className="ev-mod-ic" aria-hidden="true">{m.ic}</span>
            <strong>{m.eticheta}</strong>
            <span className="hint">{m.text}</span>
          </button>
        ))}
      </div>
      {f.mod === 'inscrieri' && (
        <div className="ev-niv">
          <Comutator on={f.jurizare} onChange={set('jurizare')}>
            <strong>Evenimentul are jurizare</strong>
            <span className="hint">Se adaugă etapa „Jurizare” după închiderea înscrierilor; înscrierea cere un video.</span>
          </Comutator>
          {f.jurizare && (
            <>
              <div className="ev-niv-t"><strong>Juriu</strong><span className="hint">doar reprezentanți zonali · dreptul se dă pentru acest eveniment</span></div>
              <div className="ev-chips">
                {reps.map((r) => (
                  <Chip key={r.id} on={f.juriu.includes(r.id)} onClick={() => set('juriu')(comuta(f.juriu, r.id))} sub={r.regiuni || '—'}>{r.nume}</Chip>
                ))}
              </div>
              <p className="hint">Nota e generală, de la 0 la 10, cu zecimale (ex. 8,4). Jurații văd numele corurilor și notele colegilor. Notele nu ajung niciodată la dirijori.</p>
              <div className="ev-campuri">
                <Camp eticheta="Termen limită pentru note">
                  <input type="date" value={f.note_pana_la} onChange={(ev) => set('note_pana_la')(ev.target.value)} />
                </Camp>
              </div>
            </>
          )}
        </div>
      )}
      <Camp eticheta="Descriere pentru dirijori (opțional)" hint="Ce trebuie să știe dirijorii: repertoriu, ținută, transport…">
        <textarea rows={3} maxLength={2000} value={f.descriere} onChange={(ev) => set('descriere')(ev.target.value)} />
      </Camp>
    </>,

    // ---------- 2. Cine vede ----------
    <>
      <h3 className="ev-pas-t">{f.mod === 'asignare' ? 'Din ce coruri alegi?' : 'Cine vede evenimentul?'}</h3>
      <p className="hint">
        Pornești larg (regiuni) și restrângi pas cu pas. Ce nu bifezi nu restrânge.
        {f.mod === 'asignare' && ' La „Aleg eu corurile” filtrul doar îți pregătește lista; corurile le bifezi pe pagina evenimentului.'}
        {(f.mod === 'informativ' || f.mod === 'dirijori') && ' La acest mod contează doar regiunile.'}
      </p>
      <div className="ev-niv">
        <div className="ev-niv-t"><strong>① Regiuni</strong><span className="hint">{gazdaBlocata ? 'regiunea gazdă rămâne bifată' : 'niciuna bifată = toată țara'}</span></div>
        <div className="ev-chips">
          {regiuni.map((r) => (
            <Chip key={r.id} on={f.criterii.regiuni.includes(r.id)} blocat={r.id === gazdaBlocata} onClick={() => schimbaRegiune(r.id)} sub={nrRegiune[r.id] || 0}>{r.nume}</Chip>
          ))}
        </div>
        {f.criterii.regiuni.length > 1 && <p className="hint">Reprezentanții celorlalte regiuni bifate văd evenimentul și gestionează doar corurile din regiunea lor.</p>}
      </div>
      {f.mod !== 'informativ' && f.mod !== 'dirijori' && (
        <>
          <div className="ev-niv">
            <div className="ev-niv-t"><strong>② Județe</strong><span className="hint">opțional · din regiunile alese</span></div>
            <div className="ev-chips">
              {judeteVizibile.map((j) => (
                <Chip key={j.id} on={f.criterii.judete.includes(j.id)} onClick={() => setC('judete')(comuta(f.criterii.judete, j.id))} sub={nrJudet[j.id] || 0}>{j.nume}</Chip>
              ))}
            </div>
          </div>
          <div className="ev-niv">
            <div className="ev-niv-t"><strong>③ Tip de cor</strong><span className="hint">opțional</span></div>
            <div className="ev-chips">
              {(liste.tip_formatie || []).map((t) => (
                <Chip key={t} on={f.criterii.tipuri.includes(t)} onClick={() => setC('tipuri')(comuta(f.criterii.tipuri, t))}>{t}</Chip>
              ))}
            </div>
          </div>
          <div className="ev-niv">
            <div className="ev-niv-t"><strong>④ Detalii despre cor</strong><span className="hint">opțional · cele mai fine filtre</span></div>
            <div className="ev-det">
              <div><span className="ev-eti">Status cor</span><div className="ev-chips">{ACTIVITATI.map(([k, t]) => <Chip key={k} on={f.criterii.activitate.includes(k)} onClick={() => setC('activitate')(comuta(f.criterii.activitate, k))}>{t}</Chip>)}</div></div>
              <div><span className="ev-eti">Mediu</span><div className="ev-chips">{MEDII.map(([k, t]) => <Chip key={k} on={f.criterii.mediu.includes(k)} onClick={() => setC('mediu')(comuta(f.criterii.mediu, k))}>{t}</Chip>)}</div></div>
              <div>
                <span className="ev-eti">Număr de coriști confirmați</span>
                <div className="ev-int"><input inputMode="numeric" placeholder="de la" aria-label="Coriști, de la" value={f.criterii.coristi_min} onChange={(ev) => setC('coristi_min')(ev.target.value)} /><span>–</span><input inputMode="numeric" placeholder="până la" aria-label="Coriști, până la" value={f.criterii.coristi_max} onChange={(ev) => setC('coristi_max')(ev.target.value)} /></div>
              </div>
              <div>
                <span className="ev-eti">Vârsta medie (ani)</span>
                <div className="ev-int"><input inputMode="decimal" placeholder="de la" aria-label="Vârsta medie, de la" value={f.criterii.varsta_min} onChange={(ev) => setC('varsta_min')(ev.target.value)} /><span>–</span><input inputMode="decimal" placeholder="până la" aria-label="Vârsta medie, până la" value={f.criterii.varsta_max} onChange={(ev) => setC('varsta_max')(ev.target.value)} /></div>
              </div>
              <div className="lat"><span className="ev-eti">Repertoriu (cel puțin unul)</span><div className="ev-chips">{(liste.repertoriu || []).map((t) => <Chip key={t} on={f.criterii.repertoriu.includes(t)} onClick={() => setC('repertoriu')(comuta(f.criterii.repertoriu, t))}>{t}</Chip>)}</div></div>
            </div>
          </div>
        </>
      )}
    </>,

    // ---------- 3. Plafoane și termene ----------
    f.mod === 'informativ' ? (
      <>
        <h3 className="ev-pas-t">Plafoane și termene</h3>
        <div className="alert alert-info">La un eveniment doar informativ nu există înscrieri, deci nici plafoane sau termene. Treci la pasul următor.</div>
      </>
    ) : (
      <>
        <h3 className="ev-pas-t">Plafoane și termene</h3>
        <p className="hint">{f.mod === 'asignare' ? 'La „Aleg eu corurile” plafoanele sunt doar informative.' : 'Limite pentru înscrieri. Fiecare e opțională.'}</p>
        <div className="ev-doua">
          <div className="ev-niv">
            <div className="ev-niv-t"><strong>Plafoane</strong></div>
            <div className="ev-campuri">
              <Camp eticheta={f.mod === 'dirijori' ? 'Număr maxim de dirijori' : 'Număr maxim de coruri'}>
                <input inputMode="numeric" value={f.max_coruri} onChange={(ev) => set('max_coruri')(ev.target.value)} />
              </Camp>
              {f.mod !== 'dirijori' && (
                <>
                  <Camp eticheta="Coriști maximi pe cor"><input inputMode="numeric" value={f.max_coristi_cor} onChange={(ev) => set('max_coristi_cor')(ev.target.value)} /></Camp>
                  <Camp eticheta="Total maxim de coriști"><input inputMode="numeric" value={f.max_coristi_total} onChange={(ev) => set('max_coristi_total')(ev.target.value)} /></Camp>
                </>
              )}
            </div>
            {cuInscrieri && <Comutator on={f.inchide_la_plafon} onChange={set('inchide_la_plafon')}>Închide înscrierile când se atinge plafonul</Comutator>}
          </div>
          {cuInscrieri && (
            <div className="ev-niv">
              <div className="ev-niv-t"><strong>Termene</strong><span className="hint">le văd și dirijorii</span></div>
              <div className="ev-campuri">
                <Camp eticheta="Se deschid înscrierile" hint="Gol = imediat după publicare"><input type="date" value={f.inscrieri_de_la} onChange={(ev) => set('inscrieri_de_la')(ev.target.value)} /></Camp>
                <Camp eticheta="Termen limită de înscriere"><input type="date" value={f.inscrieri_pana_la} onChange={(ev) => set('inscrieri_pana_la')(ev.target.value)} /></Camp>
                <Camp eticheta="Confirmări gata până la"><input type="date" value={f.confirmari_pana_la} onChange={(ev) => set('confirmari_pana_la')(ev.target.value)} /></Camp>
              </div>
            </div>
          )}
        </div>
        {cuInscrieri && <div className="alert alert-info">Poți închide sau redeschide înscrierile oricând, din pagina evenimentului („Mută etapa”), indiferent de termen sau plafon.</div>}
      </>
    ),

    // ---------- 4. Etape și publicare ----------
    <>
      <h3 className="ev-pas-t">Etape și publicare</h3>
      <p className="hint">Etapa arată ce se întâmplă acum cu evenimentul. O muți tu pe parcurs, iar datele de mai sus o pot avansa singure. Dirijorii o văd.</p>
      <div className="ev-niv">
        <Cronologie etapa={publicat ? z.etapa : 'pregatire'} mod={f.mod} jurizare={f.mod === 'inscrieri' && f.jurizare}
          sub={{ anuntat: 'dirijorii îl văd', inscrieri: f.inscrieri_de_la ? dataScurta(f.inscrieri_de_la) : '', inscrieri_inchise: f.inscrieri_pana_la ? dataScurta(f.inscrieri_pana_la) : '', jurizare: f.note_pana_la ? `note: ${dataScurta(f.note_pana_la)}` : '', desfasurare: dataScurta(e.data) }} />
      </div>
      <div className="ev-niv">
        <div className="ev-niv-t"><strong>Publică pentru dirijori</strong><span className="hint">decizia e a ta</span></div>
        <div className="ev-optiuni" role="radiogroup" aria-label="Publicare">
          {optiuniPublicare.map(([k, t, d]) => (
            <button key={k} type="button" role="radio" aria-checked={f.publicare === k} className={`ev-mod ev-mod-mic${f.publicare === k ? ' on' : ''}`} onClick={() => set('publicare')(k)}>
              <strong>{t}</strong>
              <span className="hint">{d}</span>
            </button>
          ))}
        </div>
        {f.publicare === 'programat' && (
          <div className="ev-campuri">
            <Camp eticheta="Data și ora publicării"><input type="datetime-local" value={f.publicare_la} onChange={(ev) => set('publicare_la')(ev.target.value)} /></Camp>
          </div>
        )}
      </div>
      <div className="ev-niv">
        <div className="ev-niv-t"><strong>Rezumat</strong><span className="hint">de verificat</span></div>
        <dl className="dl">
          <div className="dl-rand"><dt>Mod</dt><dd>{MODURI[f.mod].eticheta}{f.mod === 'inscrieri' && f.jurizare ? ` · cu jurizare (${f.juriu.length} jurați)` : ''}</dd></div>
          <div className="dl-rand"><dt>Vizibil pentru</dt><dd>{f.criterii.regiuni.length ? regiuni.filter((r) => f.criterii.regiuni.includes(r.id)).map((r) => r.nume).join(', ') : 'toată țara'}{f.mod === 'inscrieri' || f.mod === 'asignare' ? ` · ≈ ${potrivite.length} coruri` : ''}</dd></div>
          {f.mod !== 'informativ' && <div className="dl-rand"><dt>Plafoane</dt><dd>{[f.max_coruri && `${f.max_coruri} ${f.mod === 'dirijori' ? 'dirijori' : 'coruri'}`, f.max_coristi_cor && `${f.max_coristi_cor} coriști/cor`, f.max_coristi_total && `${f.max_coristi_total} coriști în total`].filter(Boolean).join(' · ') || 'fără'}</dd></div>}
          {cuInscrieri && <div className="dl-rand"><dt>Termene</dt><dd>{[f.inscrieri_de_la && `de la ${dataScurta(f.inscrieri_de_la)}`, f.inscrieri_pana_la && `până la ${dataScurta(f.inscrieri_pana_la)}`, f.confirmari_pana_la && `confirmări: ${dataScurta(f.confirmari_pana_la)}`].filter(Boolean).join(' · ') || 'fără'}</dd></div>}
        </dl>
      </div>
    </>,
  ]

  const panouEstimare = pas === 1 && f.mod !== 'informativ' && f.mod !== 'dirijori' && (
    <aside className="ev-est" aria-live="polite">
      <strong>Estimare coruri</strong>
      <span className="hint">se actualizează la fiecare bifă</span>
      <div className="ev-est-n">≈ {potrivite.length}</div>
      <span className="hint">coruri confirmate se încadrează, din {estimare?.length ?? '…'} în țară</span>
      <ul className="ev-palnie">
        {palnie.map(([t, n]) => (
          <li key={t}><span>{t}</span><span className="ev-palnie-p"><i style={{ width: `${palnie[0][1] ? (n / palnie[0][1]) * 100 : 0}%` }} /></span><b>{n}</b></li>
        ))}
      </ul>
      {estimare && potrivite.length < 10 && f.mod === 'inscrieri' && (
        <div className="alert ev-avert">Sub 10 coruri. Dacă vrei mai multe înscrieri, lărgește nivelul ③ sau ④.</div>
      )}
      <button type="button" className="btn btn-small btn-outline btn-lat" onClick={() => setVeziCoruri(!veziCoruri)} disabled={!potrivite.length}>
        {veziCoruri ? 'Ascunde corurile' : `Vezi cele ${potrivite.length} coruri`}
      </button>
      {veziCoruri && (
        <ul className="ev-est-lista">
          {potrivite.map((r) => <li key={r.cor_id}><span className="nowrap-ell" title={r.denumire}>{r.denumire}</span><span className="meta">{r.judet} · {r.nr_coristi}</span></li>)}
        </ul>
      )}
      <p className="meta">Dirijori vizați cu cont activ: <strong>{dirijoriActivi}</strong></p>
    </aside>
  )

  return (
    <Fisa eticheta="Setează evenimentul" titlu={e.nume} sub={[dataScurta(e.data), ore(e), loc(e), (e.tipuri || []).join(', ')].filter(Boolean).join(' · ')} dreapta={<span className="st st-gri">date din HUB · doar citire</span>} onInchide={onInchide} latime={1120}>
      <div className="ev-set">
        <nav className="ev-pasi" aria-label="Pașii setării">
          {PASI.map((t, i) => (
            <button key={t} type="button" className={i === pas ? 'cur' : i < pas ? 'gata' : ''} aria-current={i === pas ? 'step' : undefined} onClick={() => setPas(i)}>
              <span className="nr">{i < pas ? '✓' : i + 1}</span>
              <span className="nowrap-ell">{t}</span>
            </button>
          ))}
        </nav>
        <div className="ev-set-corp">{corp[pas]}</div>
        {panouEstimare}
      </div>
      <div className="ev-set-jos">
        <button type="button" className="btn btn-outline" onClick={() => (pas ? setPas(pas - 1) : onInchide())}>{pas ? 'Înapoi' : 'Renunță'}</button>
        <div className="row-actions">
          {pas < 3 && <button type="button" className="btn btn-outline" onClick={() => salveaza(true)} disabled={ocupat}>Salvează ciorna</button>}
          {pas < 3 ? (
            <button type="button" className="btn btn-primary" onClick={() => setPas(pas + 1)}>Continuă</button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => salveaza(false)} disabled={ocupat || (f.publicare === 'programat' && !f.publicare_la)}>
              {ocupat ? 'Se salvează…' : f.publicare === 'acum' && !publicat ? 'Salvează și publică' : 'Salvează'}
            </button>
          )}
        </div>
      </div>
    </Fisa>
  )
}
