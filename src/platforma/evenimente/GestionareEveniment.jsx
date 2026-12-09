import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { incarcaRegiuniMele, mesajEroare } from '../../lib/admin.js'
import { formatDataOra } from '../../lib/coruri.js'
import {
  ACTIVE, MODURI, STARE_INSCRIERE, dataScurta, estimeaza, etichetaEtapa, incarcaEveniment, incarcaInscrieri, incarcaRezumat,
  incarcaSetari, loc, notaText, ore,
} from '../../lib/evenimente.js'
import { Fisa, useDialog } from '../../components/Dialog.jsx'
import Alege from '../../components/Alege.jsx'
import { PageHeader } from '../pages.jsx'
import { Cifra } from '../lista/Grafice.jsx'
import { Cronologie, Etapa } from './Etape.jsx'
import SetareEveniment from './SetareEveniment.jsx'

// Pagina unui eveniment pentru Admini: datele din HUB, etapa, setările și corurile (înscrise sau alese).
// Cine setează (reprezentantul regiunii gazdă / Adminul General) are toate butoanele; reprezentanții
// celorlalte regiuni deschise văd și decid doar pentru corurile din regiunea lor.

function etapePermise(mod, jurizare) {
  if (mod === 'inscrieri') return ['anuntat', 'inscrieri', jurizare ? 'jurizare' : 'inscrieri_inchise', 'desfasurare', 'incheiat', 'amanat', 'anulat']
  if (mod === 'dirijori') return ['anuntat', 'inscrieri', 'inscrieri_inchise', 'desfasurare', 'incheiat', 'amanat', 'anulat']
  if (mod === 'asignare') return ['anuntat', 'confirmate', 'desfasurare', 'incheiat', 'amanat', 'anulat']
  return ['anuntat', 'desfasurare', 'incheiat', 'amanat', 'anulat']
}
const SELECTIE = ['inscrieri', 'inscrieri_inchise', 'jurizare']

export default function GestionareEveniment() {
  const { id } = useParams()
  const { profil } = useAuth()
  const { confirma, anunta } = useDialog()
  const [d, setD] = useState(null)
  const [eroare, setEroare] = useState('')
  const [setare, setSetare] = useState(false)
  const [alegeCoruri, setAlegeCoruri] = useState(false)
  const [etapaNoua, setEtapaNoua] = useState('')
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [e, r, s, ins] = await Promise.all([incarcaEveniment(id), incarcaRezumat(), incarcaSetari(id), incarcaInscrieri(id)])
    setD(e ? { e, z: r[id] || {}, s, ins } : { gol: true })
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Evenimentul nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  async function actiune(nume, args, mesaj) {
    setOcupat(true)
    const { data, error } = await supabase.rpc(nume, args)
    setOcupat(false)
    if (error) {
      anunta({ titlu: 'Nu s-a putut', text: mesajEroare(error), ton: 'eroare' })
      return false
    }
    await incarca().catch(() => {})
    if (mesaj) anunta({ titlu: 'Gata', text: typeof mesaj === 'function' ? mesaj(data) : mesaj })
    return true
  }

  if (eroare) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!d) return <p className="muted">Se încarcă…</p>
  if (d.gol) {
    return (
      <>
        <PageHeader titlu="Evenimentul nu a fost găsit" text="Poate a fost deschis dintr-un link vechi." />
        <Link className="btn btn-outline" to="/platforma/evenimente">← Calendar</Link>
      </>
    )
  }

  const { e, z, s, ins } = d
  const seteaza = z.poate_seta
  const active = ins.filter((i) => ACTIVE.includes(i.stare))
  const selectate = ins.filter((i) => i.stare === 'selectat' || i.stare === 'acceptat')
  const poateSelecta = SELECTIE.includes(z.etapa)
  const deJurizat = s?.jurizare

  async function muta() {
    if (!etapaNoua) return
    const t = etichetaEtapa(etapaNoua, s.mod)
    if (!(await confirma({ titlu: `Muți în „${t}”?`, text: 'Dirijorii corurilor înscrise sau alese primesc o notificare.', buton: 'Mută etapa', pericol: etapaNoua === 'anulat' }))) return
    if (await actiune('schimba_etapa_eveniment', { p_ev: id, p_etapa: etapaNoua }, `Evenimentul este acum în etapa „${t}”.`)) setEtapaNoua('')
  }

  async function confirmaFinal() {
    const n = ins.filter((i) => i.stare === 'selectat').length
    if (!(await confirma({ titlu: `Confirmi cei ${n} participanți?`, text: 'Ceilalți înscriși devin „neselectați”. Toți dirijorii primesc o notificare. Selecția nu se mai poate schimba după aceea.', buton: 'Confirmă participanții' }))) return
    actiune('confirma_participantii', { p_ev: id }, (nr) => `Au fost confirmați ${nr} participanți. Etapa este acum „${etichetaEtapa('confirmate', s.mod)}”.`)
  }

  const coloanaNume = s?.mod === 'dirijori' ? 'Dirijor' : 'Cor'
  const termen = s?.inscrieri_pana_la

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/evenimente">← Calendar</Link></div>
      <PageHeader titlu={e.nume} text={[dataScurta(e.data), ore(e), loc(e), (e.tipuri || []).join(', ')].filter(Boolean).join(' · ')}>
        <div className="row-actions">
          <Etapa cod={z.etapa} mod={z.mod} />
          <span className="st st-gri" title="Numele, data, locul și tipul se schimbă doar în HUB">date din HUB</span>
        </div>
      </PageHeader>

      {e.anulat && <div className="alert alert-err" role="status">Evenimentul a fost anulat sau scos din calendarul HUB{e.anulat_la ? ` la ${formatDataOra(e.anulat_la)}` : ''}. Rămâne aici pentru istoric.</div>}
      {z.data_anterioara && seteaza && (
        <div className="ev-banner galben" role="status">
          <span><strong>Data s-a schimbat în HUB:</strong> <s>{dataScurta(z.data_anterioara)}</s> → <strong>{dataScurta(e.data)}</strong>. Setările tale nu s-au modificat, iar dirijorii nu au fost anunțați. Termenele de înscriere nu se mută singure.</span>
          <div className="row-actions">
            <button type="button" className="btn btn-small btn-primary" disabled={ocupat} onClick={() => actiune('anunta_schimbare_data', { p_ev: id }, 'Dirijorii corurilor înscrise au fost anunțați.')}>Anunță dirijorii înscriși</button>
            <button type="button" className="btn btn-small btn-outline" disabled={ocupat} onClick={() => actiune('marcheaza_schimbare_vazuta', { p_ev: id })}>Marchează ca văzut</button>
          </div>
        </div>
      )}
      {!seteaza && z.e_national && <div className="ev-banner albastru">Eveniment național: îl setează Adminul General. Tu vezi și gestionezi corurile din regiunea ta.</div>}
      {!seteaza && !z.e_national && z.setat && (
        <div className="ev-banner albastru">
          🤝 Evenimentul este setat de <strong>{z.deschis_de || 'reprezentantul regiunii gazdă'}</strong> ({e.regiune}). Tu gestionezi doar corurile din regiunea ta; setările (mod, plafoane, etape) rămân la el.
        </div>
      )}

      {!s && (
        <div className="card ev-nesetat">
          <div>
            <h2>Evenimentul nu este setat încă</h2>
            <p className="muted">{seteaza ? 'Alege cum participă corurile, cine vede evenimentul și când îl publici. Până atunci, dirijorii nu îl văd.' : 'Îl setează reprezentantul regiunii gazdă sau Adminul General. Dirijorii nu îl văd încă.'}</p>
          </div>
          {seteaza && !e.anulat && <button type="button" className="btn btn-primary" onClick={() => setSetare(true)}>Setează evenimentul</button>}
        </div>
      )}

      {s && (
        <>
          <section className="card">
            <div className="ev-card-cap">
              <div>
                <h2>Etape</h2>
                <p className="hint">
                  {z.etapa === 'pregatire'
                    ? s.publicare_la ? `Publicare programată: ${formatDataOra(s.publicare_la)}.` : 'În pregătire: dirijorii nu văd încă evenimentul.'
                    : `Publicat din ${formatDataOra(s.publicare_la)}. Etapa se vede și la dirijori.`}
                </p>
              </div>
              {seteaza && z.etapa !== 'pregatire' && !e.anulat && (
                <div className="row-actions ev-muta">
                  <Alege ariaLabel="Etapa nouă" value={etapaNoua} onChange={setEtapaNoua} placeholder="Mută etapa…"
                    optiuni={etapePermise(s.mod, s.jurizare).filter((k) => k !== z.etapa).map((k) => ({ valoare: k, eticheta: etichetaEtapa(k, s.mod) }))} />
                  <button type="button" className="btn btn-small btn-outline" disabled={!etapaNoua || ocupat} onClick={muta}>Aplică</button>
                </div>
              )}
            </div>
            <Cronologie etapa={z.etapa} mod={s.mod} jurizare={s.jurizare}
              sub={{ inscrieri: s.inscrieri_de_la ? `de la ${dataScurta(s.inscrieri_de_la)}` : '', inscrieri_inchise: termen ? dataScurta(termen) : '', jurizare: s.note_pana_la ? `note: ${dataScurta(s.note_pana_la)}` : '', confirmate: s.confirmari_pana_la ? dataScurta(s.confirmari_pana_la) : '', desfasurare: dataScurta(e.data) }} />
          </section>

          <section className="card">
            <div className="ev-card-cap">
              <div><h2>Setări</h2><p className="hint">Deschis de {z.deschis_de || '—'} · actualizat {formatDataOra(s.actualizat_la)}</p></div>
              {seteaza && !e.anulat && <button type="button" className="btn btn-small btn-outline" onClick={() => setSetare(true)}>Modifică setările</button>}
            </div>
            <Rezumat s={s} />
          </section>

          {s.mod === 'informativ' && <div className="alert alert-info">Eveniment informativ: apare în Calendarul dirijorilor din regiunile alese, fără înscrieri.</div>}

          {s.mod !== 'informativ' && (
            <>
              <section className="ev-cifre" aria-label="Pe scurt">
                <Cifra eticheta={s.mod === 'asignare' ? 'Coruri alese' : 'Înscrieri active'} n={active.length} sub={s.max_coruri ? `plafon: ${s.max_coruri}` : 'fără plafon'} />
                <Cifra eticheta="Participă" n={selectate.length} sub={s.mod === 'asignare' ? 'confirmate de dirijori' : 'selectate de tine'} />
                <Cifra eticheta="Termen de înscriere" n={termen ? dataScurta(termen) : '—'} sub={s.inscrieri_de_la ? `deschise din ${dataScurta(s.inscrieri_de_la)}` : 'după publicare'} />
                <Cifra eticheta={deJurizat ? 'Jurizare' : 'Coriști înscriși'} n={deJurizat ? `${ins.filter((i) => i.nr_note > 0).length}/${active.length}` : active.reduce((t, i) => t + (i.nr_coristi || 0), 0)} sub={deJurizat ? 'coruri cu cel puțin o notă' : s.max_coristi_total ? `din ${s.max_coristi_total}` : 'fără plafon'} />
              </section>

              <section className="card">
                <div className="ev-card-cap">
                  <div>
                    <h2>{s.mod === 'asignare' ? 'Corurile alese' : s.mod === 'dirijori' ? 'Dirijorii înscriși' : 'Corurile înscrise'}</h2>
                    <p className="hint">
                      {seteaza ? 'Vezi toate regiunile deschise.' : 'Vezi doar corurile din regiunea ta; ale altor regiuni rămân la reprezentanții lor.'}
                      {s.mod !== 'asignare' && ' Înscrierea nu cere aprobare; la final bifezi tu cine participă.'}
                    </p>
                  </div>
                  <div className="row-actions">
                    {z.sunt_jurat && s.jurizare && <Link className="btn btn-small btn-outline" to={`/platforma/evenimente/${id}/jurizare`}>Jurizare</Link>}
                    {(seteaza || z.sunt_jurat) && s.jurizare && <Link className="btn btn-small btn-outline" to={`/platforma/evenimente/${id}/clasament`}>Clasament</Link>}
                    {s.mod === 'asignare' && !['desfasurare', 'incheiat', 'anulat'].includes(z.etapa) && (
                      <button type="button" className="btn btn-small btn-outline" onClick={() => setAlegeCoruri(true)}>Alege corurile</button>
                    )}
                    {seteaza && s.mod !== 'asignare' && poateSelecta && (
                      <button type="button" className="btn btn-small btn-primary" disabled={ocupat || !ins.some((i) => i.stare === 'selectat')} onClick={confirmaFinal}>
                        Confirmă participanții ({ins.filter((i) => i.stare === 'selectat').length})
                      </button>
                    )}
                  </div>
                </div>
                {ins.length === 0 ? (
                  <p className="muted">{s.mod === 'asignare' ? 'Nu ai ales încă niciun cor.' : 'Nu s-a înscris încă nimeni.'}</p>
                ) : (
                  <div className="table-wrap">
                    <table className="table ev-clas">
                      <thead>
                        <tr>
                          <th>{coloanaNume}</th><th>Județ</th>{s.mod !== 'dirijori' && <th>Coriști</th>}{s.mod !== 'dirijori' && <th>Dirijor</th>}
                          {s.jurizare && <th>Video</th>}{s.jurizare && <th>Media</th>}<th>Stare</th><th><span className="sr-only">Acțiuni</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {ins.map((i) => (
                          <tr key={i.id}>
                            <td><strong>{i.cor || i.dirijor}</strong></td>
                            <td>{i.judet || '—'}</td>
                            {s.mod !== 'dirijori' && <td>{i.nr_coristi ? `${i.nr_coristi}/${i.coristi_cor}` : '—'}</td>}
                            {s.mod !== 'dirijori' && <td>{i.dirijor || '—'}</td>}
                            {s.jurizare && <td>{i.video_link ? <a className="lk" href={i.video_link} target="_blank" rel="noreferrer">link</a> : '—'}</td>}
                            {s.jurizare && <td>{i.media !== null && i.media !== undefined ? <strong>{notaText(i.media)}</strong> : '—'}</td>}
                            <td>
                              <span className={`st ${STARE_INSCRIERE[i.stare]?.clasa}`}>{STARE_INSCRIERE[i.stare]?.eticheta}</span>
                              {i.motiv && <div className="meta" title={i.motiv}>{i.motiv}</div>}
                            </td>
                            <td className="row-actions">
                              {i.gestionez && s.mod !== 'asignare' && poateSelecta && i.stare === 'inscris' && (
                                <button type="button" className="btn btn-small btn-primary" disabled={ocupat} onClick={() => actiune('selecteaza_inscrieri', { p_ev: id, p_ids: [i.id], p_selectat: true })}>Selectează</button>
                              )}
                              {i.gestionez && s.mod !== 'asignare' && poateSelecta && i.stare === 'selectat' && (
                                <button type="button" className="btn btn-small btn-outline" disabled={ocupat} onClick={() => actiune('selecteaza_inscrieri', { p_ev: id, p_ids: [i.id], p_selectat: false })}>Debifează</button>
                              )}
                              {i.gestionez && s.mod === 'asignare' && !['desfasurare', 'incheiat', 'anulat'].includes(z.etapa) && (
                                <button type="button" className="btn btn-small btn-outline" disabled={ocupat}
                                  onClick={async () => (await confirma({ titlu: 'Scoți corul?', text: `„${i.cor}” nu mai participă. Dirijorul primește o notificare.`, buton: 'Scoate', pericol: true })) && actiune('seteaza_asignari', { p_ev: id, p_adauga: [], p_scoate: [i.cor_id] })}>
                                  Scoate
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {setare && (
        <SetareEveniment eveniment={e} rezumat={z} setari={s} onInchide={() => setSetare(false)}
          onSalvat={async (mesaj) => { setSetare(false); await incarca().catch(() => {}); anunta({ titlu: 'Gata', text: mesaj }) }} />
      )}
      {alegeCoruri && (
        <AlegeCoruri eveniment={e} setari={s} rezumat={z} inscrieri={ins} profilId={profil.id} onInchide={() => setAlegeCoruri(false)}
          onSalvat={async () => { setAlegeCoruri(false); await incarca().catch(() => {}); anunta({ titlu: 'Gata', text: 'Lista corurilor a fost actualizată. Dirijorii au primit notificare (dacă evenimentul e publicat).' }) }} />
      )}
    </>
  )
}

function Rezumat({ s }) {
  const c = s.criterii || {}
  const detalii = [
    c.judete?.length && `${c.judete.length} județe`,
    c.tipuri?.length && c.tipuri.join(', '),
    c.activitate?.length && c.activitate.join('/'),
    c.mediu?.length && c.mediu.join('/'),
    (c.coristi_min ?? c.coristi_max) !== undefined && `${c.coristi_min ?? 0}–${c.coristi_max ?? '∞'} coriști`,
    (c.varsta_min ?? c.varsta_max) !== undefined && `vârstă medie ${c.varsta_min ?? 0}–${c.varsta_max ?? '∞'}`,
    c.repertoriu?.length && `repertoriu: ${c.repertoriu.join(', ')}`,
  ].filter(Boolean)
  return (
    <dl className="dl">
      <div className="dl-rand"><dt>Mod</dt><dd>{MODURI[s.mod]?.eticheta}{s.jurizare ? ` · cu jurizare (${s.juriu.length} jurați)` : ''}</dd></div>
      <div className="dl-rand"><dt>Regiuni</dt><dd>{c.regiuni?.length ? `${c.regiuni.length} ${c.regiuni.length === 1 ? 'regiune' : 'regiuni'}` : 'toată țara'}{detalii.length ? ` · ${detalii.join(' · ')}` : ''}</dd></div>
      {s.mod !== 'informativ' && <div className="dl-rand"><dt>Plafoane</dt><dd>{[s.max_coruri && `${s.max_coruri} ${s.mod === 'dirijori' ? 'dirijori' : 'coruri'}`, s.max_coristi_cor && `${s.max_coristi_cor} coriști/cor`, s.max_coristi_total && `${s.max_coristi_total} coriști în total`].filter(Boolean).join(' · ') || 'fără'}</dd></div>}
      {s.descriere && <div className="dl-rand"><dt>Pentru dirijori</dt><dd>{s.descriere}</dd></div>}
    </dl>
  )
}

// „Aleg eu corurile”: corurile care se încadrează în criterii; bifezi cine participă.
function AlegeCoruri({ eveniment: e, setari: s, rezumat: z, inscrieri, profilId, onInchide, onSalvat }) {
  const { anunta } = useDialog()
  const [coruri, setCoruri] = useState(null)
  const [regMele, setRegMele] = useState([])
  const initiale = useMemo(() => inscrieri.map((i) => i.cor_id), [inscrieri])
  const [alese, setAlese] = useState(initiale)
  const [ocupat, setOcupat] = useState(false)

  useEffect(() => {
    estimeaza(s.criterii).then((r) => setCoruri(r.filter((x) => x.n4 || initiale.includes(x.cor_id)))).catch(() => setCoruri([]))
    incarcaRegiuniMele(profilId).then((r) => setRegMele(r.map((x) => x.id))).catch(() => {})
  }, [s.criterii, initiale, profilId])

  const pot = (c) => z.poate_seta || regMele.includes(c.regiune_id)
  const stare = (corId) => inscrieri.find((i) => i.cor_id === corId)?.stare

  async function salveaza() {
    setOcupat(true)
    const { error } = await supabase.rpc('seteaza_asignari', {
      p_ev: e.id,
      p_adauga: alese.filter((x) => !initiale.includes(x)),
      p_scoate: initiale.filter((x) => !alese.includes(x)),
    })
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut salva', text: mesajEroare(error), ton: 'eroare' })
    else onSalvat()
  }

  const noi = alese.filter((x) => !initiale.includes(x)).length
  const scoase = initiale.filter((x) => !alese.includes(x)).length
  return (
    <Fisa eticheta="Aleg eu corurile" titlu={e.nume} sub="Corurile confirmate care se încadrează în criteriile evenimentului." onInchide={onInchide} latime={900}>
      {!coruri ? <p className="muted">Se încarcă…</p> : coruri.length === 0 ? (
        <p className="muted">Niciun cor confirmat nu se încadrează. Lărgește criteriile din „Modifică setările”, pasul 2.</p>
      ) : (
        <div className="table-wrap">
          <table className="table ev-clas">
            <thead><tr><th><span className="sr-only">Ales</span></th><th>Cor</th><th>Județ</th><th>Tip</th><th>Coriști</th><th>Dirijor</th><th>Stare</th></tr></thead>
            <tbody>
              {coruri.map((c) => (
                <tr key={c.cor_id}>
                  <td><input type="checkbox" className="ev-bifa" aria-label={`Alege ${c.denumire}`} disabled={!pot(c)} checked={alese.includes(c.cor_id)}
                    onChange={() => setAlese(alese.includes(c.cor_id) ? alese.filter((x) => x !== c.cor_id) : [...alese, c.cor_id])} /></td>
                  <td><strong>{c.denumire}</strong></td>
                  <td>{c.judet}</td>
                  <td>{c.tip_formatie || '—'}</td>
                  <td>{c.nr_coristi}</td>
                  <td>{c.dirijor_activ ? c.dirijor : <span className="meta">fără dirijor activ</span>}</td>
                  <td>{stare(c.cor_id) ? <span className={`st ${STARE_INSCRIERE[stare(c.cor_id)].clasa}`}>{STARE_INSCRIERE[stare(c.cor_id)].eticheta}</span> : !pot(c) ? <span className="meta">altă regiune</span> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="alert alert-info">Dirijorul confirmă sau refuză (cu un motiv), iar tu primești notificare. Prezența efectivă o confirmă dirijorul după eveniment.</div>
      <div className="ev-set-jos">
        <button type="button" className="btn btn-outline" onClick={onInchide}>Renunță</button>
        <button type="button" className="btn btn-primary" disabled={ocupat || (!noi && !scoase)} onClick={salveaza}>
          {noi && scoase ? `Adaugă ${noi}, scoate ${scoase}` : scoase ? `Scoate ${scoase}` : `Notifică dirijorii (${noi})`}
        </button>
      </div>
    </Fisa>
  )
}
