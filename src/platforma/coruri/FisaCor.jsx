import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { EVENIMENT_COR, STARE_CORIST, STATUS_COR, formatData, formatDataOra, numeCor, stareCorist, varsta } from '../../lib/coruri.js'
import { ACTIVITATE, incarcaListaCoruri, incarcaListaDirijori, mesajEroare } from '../../lib/admin.js'
import { incarcaListe } from '../../lib/liste.js'
import { numeAfisat } from '../../lib/nume.js'
import { Bife, Camp, Select, dinListe } from '../../components/Campuri.jsx'
import Combobox from '../../components/Combobox.jsx'
import { StatusCor } from './CoruriMele.jsx'
import { PageHeader } from '../pages.jsx'

function Rand({ eticheta, children }) {
  return (
    <div className="dl-rand">
      <dt>{eticheta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  )
}

const SELECT =
  '*, judete(nume), localitati(nume), institutii(denumire, validata), coristi(*), istoric_cor(id, tip, text, creat_la), ' +
  'coruri_dirijori(principal, profile(id, nume, prenume, telefon, email, localitate, functie, studii, status, judete(nume)))'

function Decizie({ cor, onGata }) {
  const [mesaj, setMesaj] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)

  async function decide(decizie) {
    setEroare('')
    if (decizie === 'clarificari' && mesaj.trim().length < 5) return setEroare('Scrie dirijorului ce trebuie clarificat.')
    if (decizie === 'confirmat' && !window.confirm(`Confirmi dirijorul, corul „${cor.denumire}” și cei ${cor.coristi.length} coriști?`)) return
    setOcupat(true)
    const { error } = await supabase.rpc('decide_cor', { p_id: cor.id, p_decizie: decizie, p_mesaj: mesaj.trim() || null })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(decizie === 'confirmat' ? 'Corul a fost confirmat. Dirijorul a primit o notificare.' : 'Ai cerut clarificări. Dirijorul a primit mesajul tău.')
  }

  return (
    <aside className="card plx-decizie" aria-labelledby="decizia">
      <div className="th" id="decizia">Decizia ta</div>
      <div className="camp">
        <label htmlFor="mesaj-decizie">Mesaj către dirijor <span className="opt">· obligatoriu la clarificări</span></label>
        <textarea id="mesaj-decizie" rows={4} value={mesaj} onChange={(e) => setMesaj(e.target.value)} maxLength={2000} placeholder="Ex.: Te rugăm să adaugi e-mailul oficial al școlii." />
      </div>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="decizie-butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={() => decide('confirmat')}>Confirmă dirijorul, corul și coriștii</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={() => decide('clarificari')}>Cere clarificări</button>
      </div>
      <p className="hint">
        La confirmare, coriștii devin confirmați, iar instituția adăugată de dirijor intră în listă. Acordurile GDPR se vor trimite automat într-o etapă următoare.
        La clarificări, dirijorul corectează și retrimite.
      </p>
    </aside>
  )
}

// Coriștii noi propuși la un cor confirmat: reprezentantul îi confirmă sau cere corecturi (mesaj obligatoriu).
function CoristiNoi({ cor, propusi, onGata }) {
  const [alesi, setAlesi] = useState(() => new Set(propusi.filter((k) => !k.mesaj_corectare).map((k) => k.id)))
  const [mesaj, setMesaj] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const comuta = (id) => setAlesi((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function decide(decizie) {
    setEroare('')
    if (!alesi.size) return setEroare('Bifează cel puțin un corist.')
    if (decizie === 'corectare' && mesaj.trim().length < 5) return setEroare('Scrie dirijorului ce trebuie corectat.')
    setOcupat(true)
    const { error } = await supabase.rpc('decide_coristi', { p_cor: cor.id, p_ids: [...alesi], p_decizie: decizie, p_mesaj: mesaj.trim() || null })
    setOcupat(false)
    if (error) return setEroare(error.message)
    onGata(decizie === 'confirmat'
      ? `${alesi.size === 1 ? 'Coristul a fost confirmat' : `Cei ${alesi.size} coriști au fost confirmați`}. Dirijorul a primit o notificare.`
      : 'Ai cerut corecturi. Dirijorul a primit mesajul tău.')
  }

  return (
    <aside className="card plx-decizie" aria-labelledby="coristi-noi">
      <div className="th" id="coristi-noi">Coriști noi de confirmat ({propusi.length})</div>
      <ul className="plx-noi">
        {propusi.map((k) => {
          const ani = varsta(k.data_nasterii)
          return (
            <li key={k.id}>
              <label>
                <input type="checkbox" checked={alesi.has(k.id)} onChange={() => comuta(k.id)} />
                <span>
                  <strong>{[k.nume, k.prenume].filter(Boolean).join(' ')}</strong>
                  <span className="meta">{ani ?? '—'} ani · {ani !== null && ani < 16 ? `părinte: ${k.nume_parinte || '—'}` : k.email_contact}</span>
                  {k.mesaj_corectare && <span className="meta">Corectură cerută: „{k.mesaj_corectare}”</span>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="camp">
        <label htmlFor="mesaj-coristi">Mesaj către dirijor <span className="opt">· obligatoriu la corecturi</span></label>
        <textarea id="mesaj-coristi" rows={3} value={mesaj} onChange={(e) => setMesaj(e.target.value)} maxLength={2000} placeholder="Ex.: Verifică data nașterii." />
      </div>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      <div className="decizie-butoane">
        <button className="btn btn-primary" disabled={ocupat} onClick={() => decide('confirmat')}>Confirmă coriștii bifați</button>
        <button className="btn btn-outline" disabled={ocupat} onClick={() => decide('corectare')}>Cere corecturi</button>
      </div>
      <p className="hint">Corul rămâne confirmat. Coriștii confirmați intră în lista pentru acordurile GDPR, care se vor trimite într-o etapă următoare.</p>
    </aside>
  )
}

// Datele corului: citire, iar pentru corurile confirmate din regiunile proprii, modificare.
function DateCor({ cor, poate, onSalvat }) {
  const [liste, setListe] = useState(null)
  const [f, setF] = useState(null)
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const localitate = cor.localitati?.nume || cor.localitate_text

  async function incepe() {
    setEroare('')
    if (!liste) {
      try {
        setListe(await incarcaListe())
      } catch {
        return setEroare('Listele nu s-au putut încărca. Încearcă din nou.')
      }
    }
    setF({ denumire: cor.denumire, tip_formatie: cor.tip_formatie || '', structura_vocala: cor.structura_vocala || '', nivel: cor.nivel || '', repertoriu: cor.repertoriu || [] })
  }
  async function salveaza(e) {
    e.preventDefault()
    setOcupat(true)
    const { error } = await supabase.rpc('editeaza_cor_admin', { p_id: cor.id, p_date: f })
    setOcupat(false)
    if (error) return setEroare(mesajEroare(error))
    setF(null)
    onSalvat('Datele corului au fost salvate.')
  }

  return (
    <section className="card plx-sectiune">
      <div className="fs-cap">
        <h2>Cor</h2>
        {poate && !f && <button className="btn btn-small btn-outline" onClick={incepe}>Modifică</button>}
      </div>
      {f && liste ? (
        <form onSubmit={salveaza} className="fs-form">
          <Camp label="Nume cor" obligatoriu>{(id) => <input id={id} value={f.denumire} onChange={(e) => setF({ ...f, denumire: e.target.value })} maxLength={150} />}</Camp>
          <div className="rand">
            <Camp label="Tip cor" obligatoriu>{(id) => <Select id={id} value={f.tip_formatie} onChange={(v) => setF({ ...f, tip_formatie: v })} optiuni={dinListe(liste.tip_formatie)} />}</Camp>
            <Camp label="Structură vocală">{(id) => <Select id={id} value={f.structura_vocala} onChange={(v) => setF({ ...f, structura_vocala: v })} optiuni={dinListe(liste.structura_vocala)} gol="—" />}</Camp>
            <Camp label="Nivel">{(id) => <Select id={id} value={f.nivel} onChange={(v) => setF({ ...f, nivel: v })} optiuni={dinListe(liste.nivel)} gol="—" />}</Camp>
          </div>
          <Bife legend="Repertoriu" optiuni={liste.repertoriu || []} valori={f.repertoriu} onChange={(v) => setF({ ...f, repertoriu: v })} />
          {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
          <div className="fs-butoane">
            <button className="btn btn-primary" disabled={ocupat}>Salvează</button>
            <button type="button" className="btn btn-outline" disabled={ocupat} onClick={() => setF(null)}>Renunță</button>
          </div>
          <p className="hint">Localitatea și instituția nu se schimbă de aici: țin de regiunea corului și de lista instituțiilor.</p>
        </form>
      ) : (
        <>
          {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
          <dl className="dl">
            <Rand eticheta="Tip">{[cor.tip_formatie, cor.structura_vocala].filter(Boolean).join(', ')}</Rand>
            <Rand eticheta="Localitate">{localitate && `${localitate}${cor.mediu ? ` (${cor.mediu})` : ''}`}</Rand>
            <Rand eticheta="Instituție">{cor.institutii && `${cor.institutii.denumire}${cor.institutii.validata ? '' : ' (adăugată de dirijor)'}`}</Rand>
            <Rand eticheta="E-mail instituție">{cor.email_institutie}</Rand>
            <Rand eticheta="Categorii de vârstă">{cor.categorii_varsta.join(', ')}</Rand>
            <Rand eticheta="Repertoriu">{cor.repertoriu.join(', ')}</Rand>
            <Rand eticheta="Nivel / repetiții">{[cor.nivel, cor.repetitii].filter(Boolean).join(' · ')}</Rand>
            <Rand eticheta="Descriere">{cor.descriere}</Rand>
          </dl>
        </>
      )}
    </section>
  )
}

// Statusul de activitate al unui cor confirmat (manual până la calendar).
function Activitate({ cor, poate, onSalvat }) {
  const [eroare, setEroare] = useState('')
  async function schimba(v) {
    setEroare('')
    const { error } = await supabase.rpc('editeaza_cor_admin', { p_id: cor.id, p_date: { activitate: v } })
    if (error) return setEroare(mesajEroare(error))
    onSalvat(`Statusul corului este acum: ${ACTIVITATE[v].eticheta.toLowerCase()}.`)
  }
  const a = ACTIVITATE[cor.activitate]
  return (
    <section className="card plx-sectiune">
      <h2>Status</h2>
      <div className="fs-status">
        <span className={`st ${a.clasa}`}>{a.eticheta}</span>
        {poate && (
          <label>
            <span className="sr-only">Schimbă statusul</span>
            <select value={cor.activitate} onChange={(e) => schimba(e.target.value)}>
              {Object.entries(ACTIVITATE).map(([k, x]) => (
                <option key={k} value={k}>{x.eticheta}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="hint">{a.text} Deocamdată se setează manual; după calendar, „activ” și „pasiv” se vor calcula din evenimente.</p>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
    </section>
  )
}

// Dirijorul principal: legătură spre fișa lui și, pentru regiunea proprie, alegerea altui dirijor.
function DirijorPrincipal({ cor, dirijor, poate, onSalvat }) {
  const [lista, setLista] = useState(null)
  const [ales, setAles] = useState('')
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const activ = dirijor?.status === 'aprobat'

  const iteme = useMemo(
    () =>
      (lista || [])
        .filter((d) => d.status === 'aprobat' && d.judet_id && d.id !== dirijor?.id)
        .map((d) => ({ key: d.id, label: numeAfisat(d) || d.email, sub: [d.judet, d.localitate, d.email].filter(Boolean).join(' · '), search: `${numeAfisat(d)} ${d.email} ${d.judet || ''}` })),
    [lista, dirijor],
  )

  async function deschide() {
    setEroare('')
    try {
      setLista(await incarcaListaDirijori())
    } catch {
      setEroare('Lista dirijorilor nu s-a putut încărca.')
    }
  }
  async function confirma() {
    const nou = iteme.find((i) => i.key === ales)
    if (!nou) return setEroare('Alege un dirijor din listă.')
    if (!window.confirm(`${nou.label} devine dirijorul principal al corului „${cor.denumire}”${dirijor ? `, în locul lui ${numeAfisat(dirijor) || dirijor.email}` : ''}. Continui?`)) return
    setOcupat(true)
    const { error } = await supabase.rpc('atribuie_dirijor', { p_cor: cor.id, p_profil: ales })
    setOcupat(false)
    if (error) return setEroare(mesajEroare(error))
    setLista(null)
    setAles('')
    onSalvat(`${nou.label} este acum dirijorul principal. A primit o notificare.`)
  }

  return (
    <section className={`card plx-sectiune ${activ ? '' : 'fs-alerta'}`}>
      <h2>Dirijor principal</h2>
      {dirijor ? (
        <p className="fs-dirijor">
          <Link className="lk" to={`/platforma/dirijori/${dirijor.id}`}>{numeAfisat(dirijor) || dirijor.email}</Link>
          {!activ && <span className="st st-portocaliu">Cont dezactivat</span>}
        </p>
      ) : (
        <p className="muted">Corul nu are dirijor principal.</p>
      )}
      {!activ && <p className="hint">Corul apare „Fără dirijor” până alegi un dirijor activ.</p>}
      {poate && !lista && (
        <button className="btn btn-small btn-outline" onClick={deschide}>{activ ? 'Schimbă dirijorul' : 'Alege un dirijor'}</button>
      )}
      {poate && lista && (
        <div className="fs-alege">
          <Combobox label="Dirijor nou" items={iteme} value={ales} onChange={setAles} placeholder="Scrie numele sau e-mailul" hint="Doar dirijori activi, cu datele completate. Dacă e deja dirijor secundar, devine principal." emptyText="Niciun dirijor găsit" />
          <div className="fs-butoane">
            <button className="btn btn-small btn-primary" disabled={ocupat || !ales} onClick={confirma}>Confirmă</button>
            <button className="btn btn-small btn-outline" disabled={ocupat} onClick={() => { setLista(null); setAles('') }}>Renunță</button>
          </div>
        </div>
      )}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
    </section>
  )
}

// Fișa corului, pentru Admini: date, dirijor, coriști, verificări, cronologie și deciziile
// (confirmarea cererii, coriștii noi, schimbarea dirijorului, statusul).
export default function FisaCor() {
  const { id } = useParams()
  const [cor, setCor] = useState(null)
  const [rand, setRand] = useState(null) // rândul din lista corurilor: regiune, totaluri, drept de modificare
  const [verificari, setVerificari] = useState([])
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')

  const incarca = useCallback(async () => {
    const [c, v, lista] = await Promise.all([
      supabase.from('coruri').select(SELECT).eq('id', id).maybeSingle(),
      supabase.rpc('verificari_cor', { p_id: id }),
      incarcaListaCoruri(),
    ])
    const r = lista.find((x) => x.id === id)
    if (c.error || !c.data || !r) return setEroare('Corul nu există sau nu ai acces la el.')
    c.data.coristi = (c.data.coristi || []).filter((k) => k.stare !== 'scos').sort((a, b) => (a.adaugat_la < b.adaugat_la ? -1 : 1))
    c.data.istoric_cor = (c.data.istoric_cor || []).sort((a, b) => a.id - b.id)
    setCor(c.data)
    setRand(r)
    setVerificari(v.data || [])
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Fișa corului nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  if (eroare && !cor) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!cor || !rand) return <p className="muted">Se încarcă…</p>

  const gestionez = rand.gestionez
  const dupa = (m) => {
    setMesaj(m)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    incarca().catch(() => {})
  }
  const dirijor = cor.coruri_dirijori.find((d) => d.principal)?.profile
  const secundari = cor.coruri_dirijori.filter((d) => !d.principal && d.profile).map((d) => numeAfisat(d.profile))
  const propusi = cor.status === 'confirmat' ? cor.coristi.filter((k) => k.stare === 'propus') : []
  const sub16 = cor.coristi.filter((k) => (varsta(k.data_nasterii) ?? 99) < 16).length
  const confirmat = cor.status === 'confirmat'

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/coruri">Coruri</Link> › {cor.denumire}</div>
      <PageHeader
        titlu={numeCor(cor.tip_formatie, cor.denumire)}
        text={`Județ ${rand.judet || '—'} → ${rand.regiune ? `regiunea ${rand.regiune}` : 'fără regiune'}${gestionez ? '' : ' · doar citire'}${cor.trimis_la ? ` · trimis la ${formatDataOra(cor.trimis_la)}` : ''}`}
      >
        <div className="fs-actiuni">
          {confirmat ? <span className={`st ${ACTIVITATE[cor.activitate].clasa}`}>{ACTIVITATE[cor.activitate].eticheta}</span> : <StatusCor status={cor.status} />}
        </div>
      </PageHeader>
      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}

      <div className="plx-prima-rand">
        <div className="plx-formular formular-lat">
          <div className="plx-doua">
            <section className="card plx-sectiune">
              <h2>Dirijor</h2>
              {dirijor ? (
                <dl className="dl">
                  <Rand eticheta="Nume">{numeAfisat(dirijor)}</Rand>
                  <Rand eticheta="Telefon">{dirijor.telefon && <a className="lk" href={`tel:${dirijor.telefon}`}>{dirijor.telefon}</a>}</Rand>
                  <Rand eticheta="E-mail">{dirijor.email && <a className="lk" href={`mailto:${dirijor.email}`}>{dirijor.email}</a>}</Rand>
                  <Rand eticheta="Localitate">{[dirijor.localitate, dirijor.judete?.nume].filter(Boolean).join(', ')}</Rand>
                  <Rand eticheta="Funcție">{dirijor.functie}</Rand>
                  <Rand eticheta="Studii">{dirijor.studii}</Rand>
                  {secundari.length > 0 && <Rand eticheta="Dirijori secundari">{secundari.join(', ')}</Rand>}
                </dl>
              ) : (
                <p className="muted">Corul nu are dirijor principal.</p>
              )}
            </section>
            <DateCor key={cor.actualizat_la} cor={cor} poate={gestionez && confirmat} onSalvat={dupa} />
          </div>

          <section className="card plx-sectiune">
            <h2>Componența corului</h2>
            {!gestionez ? (
              <p className="muted">Datele coriștilor le vede doar reprezentantul regiunii corului. Pe scurt: {rand.nr_coristi} coriști{rand.media_varsta !== null ? `, media de vârstă ${String(rand.media_varsta).replace('.', ',')} ani` : ''}.</p>
            ) : (
              <>
                <div className="coristi-cap">
                  <span className="st st-gri">{cor.coristi.length} coriști</span>
                  <span className="st st-galben">{sub16} sub 16 ani</span>
                  <span className="st st-gri">{cor.coristi.length - sub16} de 16 ani sau mai mult</span>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Nume</th><th>Data nașterii</th><th>Vârstă</th><th>Acord GDPR de la</th><th>E-mail</th><th>Clasa</th>{confirmat && <th>Stare</th>}</tr>
                    </thead>
                    <tbody>
                      {cor.coristi.map((k) => {
                        const ani = varsta(k.data_nasterii)
                        return (
                          <tr key={k.id}>
                            <td><strong>{[k.nume, k.prenume].filter(Boolean).join(' ')}</strong></td>
                            <td>{formatData(k.data_nasterii)}</td>
                            <td>{ani ?? '—'} ani</td>
                            <td>{ani !== null && ani < 16 ? `părinte: ${k.nume_parinte || '—'}` : 'corist'}</td>
                            <td>{k.email_contact}</td>
                            <td>{k.clasa || '—'}</td>
                            {confirmat && (
                              <td><span className={`st ${STARE_CORIST[stareCorist(k)]?.clasa || 'st-gri'}`}>{STARE_CORIST[stareCorist(k)]?.eticheta || k.stare}</span></td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <div className="plx-doua">
            <section className="card plx-sectiune">
              <h2>Verificări automate</h2>
              <ul className="verificari">
                {verificari.map((v) => (
                  <li key={v.cod} className={v.ok ? 'ok' : 'atentie'}>
                    <span className="ic" aria-hidden="true">{v.ok ? '✓' : '!'}</span>
                    <div>
                      <strong>{v.titlu}</strong>
                      {v.detaliu && <div className="meta">{v.detaliu}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card plx-sectiune">
              <h2>Cronologie</h2>
              <ol className="cronologie">
                {cor.istoric_cor.map((e) => (
                  <li key={e.id}>
                    <strong>{EVENIMENT_COR[e.tip] || e.tip}</strong>
                    <span className="meta">{formatDataOra(e.creat_la)}</span>
                    {e.text && <p>{e.text}</p>}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>

        <div className="fc-dreapta">
          {cor.status === 'in_asteptare' && gestionez ? (
            <Decizie cor={cor} onGata={dupa} />
          ) : propusi.length > 0 && gestionez ? (
            <CoristiNoi key={propusi.map((k) => k.id + (k.mesaj_corectare || '')).join()} cor={cor} propusi={propusi} onGata={dupa} />
          ) : !confirmat ? (
            <section className="card plx-sectiune">
              <h2>Cererea de confirmare</h2>
              <p className="muted">{cor.status === 'in_asteptare' ? `Decide reprezentantul regiunii ${rand.regiune || 'corului'}.` : STATUS_COR[cor.status]?.text}</p>
              {cor.mesaj_decizie && <p className="citat">„{cor.mesaj_decizie}”</p>}
            </section>
          ) : null}
          {confirmat && <Activitate cor={cor} poate={gestionez} onSalvat={dupa} />}
          <DirijorPrincipal cor={cor} dirijor={dirijor} poate={gestionez} onSalvat={dupa} />
          <section className="card plx-sectiune">
            <h2>Statistici</h2>
            <div className="fs-cifre">
              <div><span className="meta">Coriști</span><strong>{rand.nr_coristi}</strong></div>
              <div><span className="meta">Media de vârstă</span><strong>{rand.media_varsta === null ? '—' : String(rand.media_varsta).replace('.', ',')}</strong></div>
              <div><span className="meta">Confirmat la</span><strong className="fs-mic">{confirmat ? formatData(cor.decis_la) : '—'}</strong></div>
              <div><span className="meta">Evenimente</span><strong className="fs-mic">după calendar</strong></div>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
