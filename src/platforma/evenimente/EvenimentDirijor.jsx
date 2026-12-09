import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { mesajEroare } from '../../lib/admin.js'
import {
  STARE_INSCRIERE, adresaRedare, azi, dataScurta, evenimenteleMele, incarcaCoristiConfirmati, incarcaEveniment, linkVideoValid, loc, ore,
} from '../../lib/evenimente.js'
import { Fisa, useDialog } from '../../components/Dialog.jsx'
import { PageHeader } from '../pages.jsx'
import { Cronologie, Etapa } from './Etape.jsx'

// Pagina unui eveniment pentru dirijor: etapa, termenele și ce poate face (înscrie corul, se înscrie singur,
// confirmă sau refuză un cor ales de reprezentant). Notele juriului nu ajung niciodată aici.

const zileRamase = (d) => Math.round((new Date(d) - new Date(azi())) / 86400000)

export default function EvenimentDirijor() {
  const { id } = useParams()
  const { confirma, anunta } = useDialog()
  const [d, setD] = useState(null)
  const [eroare, setEroare] = useState('')
  const [formular, setFormular] = useState(null) // { cor, inscriere, tip: 'inscriere' | 'accept' }
  const [refuz, setRefuz] = useState(null)
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [e, mele] = await Promise.all([incarcaEveniment(id), evenimenteleMele()])
    const m = mele.find((x) => x.eveniment_id === id)
    setD(e && m ? { e, m } : { gol: true })
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Evenimentul nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  async function actiune(nume, args, mesaj) {
    setOcupat(true)
    const { error } = await supabase.rpc(nume, args)
    setOcupat(false)
    if (error) {
      anunta({ titlu: 'Nu s-a putut', text: mesajEroare(error), ton: 'eroare' })
      return false
    }
    await incarca().catch(() => {})
    if (mesaj) anunta({ titlu: 'Gata', text: mesaj })
    return true
  }

  if (eroare) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!d) return <p className="muted">Se încarcă…</p>
  if (d.gol) {
    return (
      <>
        <PageHeader titlu="Evenimentul nu este disponibil" text="Nu a fost găsit sau nu este (încă) deschis corurilor tale." />
        <Link className="btn btn-outline" to="/platforma/evenimente">← Calendar</Link>
      </>
    )
  }

  const { e, m } = d
  const deschise = m.etapa === 'inscrieri'
  const inscrieriCor = (m.inscrieri || []).filter((i) => i.cor_id)
  const inscriereaMea = (m.inscrieri || []).find((i) => !i.cor_id)
  const coruri = [...(m.coruri_eligibile || [])]
  for (const i of inscrieriCor) if (!coruri.some((c) => c.id === i.cor_id)) coruri.push({ id: i.cor_id, denumire: i.cor })
  const deLa = m.inscrieri_de_la && m.inscrieri_de_la > azi() ? m.inscrieri_de_la : null

  const eticheta = (st) => <span className={`st ${STARE_INSCRIERE[st]?.clasa}`}>{st === 'asignat' ? 'Ales de reprezentant' : STARE_INSCRIERE[st]?.eticheta}</span>

  async function retrage(i, text) {
    if (!(await confirma({ titlu: 'Retragi înscrierea?', text, buton: 'Retrage', pericol: true }))) return
    actiune('retrage_inscriere', { p_inscriere: i.id }, 'Înscrierea a fost retrasă.')
  }

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/evenimente">← Calendar</Link></div>
      <PageHeader titlu={e.nume} text={[dataScurta(e.data), ore(e), loc(e)].filter(Boolean).join(' · ')}>
        <Etapa cod={m.etapa} mod={m.mod} />
      </PageHeader>

      <section className="card">
        <Cronologie etapa={m.etapa} mod={m.mod} jurizare={m.jurizare}
          sub={{ inscrieri: m.inscrieri_pana_la ? `până pe ${dataScurta(m.inscrieri_pana_la)}` : '', desfasurare: dataScurta(e.data) }} />
        {(m.mod === 'inscrieri' || m.mod === 'dirijori') && (
          <div className="ev-pastile">
            {m.max_coruri && <span className="ev-pastila">{m.ocupate} din {m.max_coruri} locuri ocupate</span>}
            {m.max_coristi_cor && m.mod === 'inscrieri' && <span className="ev-pastila">maxim {m.max_coristi_cor} coriști pe cor</span>}
            {deLa && <span className="ev-pastila galben">înscrierile se deschid pe {dataScurta(deLa)}</span>}
            {deschise && m.inscrieri_pana_la && <span className="ev-pastila galben">{zileRamase(m.inscrieri_pana_la) === 0 ? 'ultima zi de înscriere' : `mai sunt ${zileRamase(m.inscrieri_pana_la)} zile`}</span>}
            {m.jurizare && <span className="ev-pastila">cu jurizare: înscrierea cere un video</span>}
          </div>
        )}
        {m.descriere && <p className="ev-descriere">{m.descriere}</p>}
      </section>

      {m.mod === 'informativ' && <div className="alert alert-info">Eveniment informativ: nu are înscrieri.</div>}

      {m.mod === 'inscrieri' && (
        <section className="card">
          <h2>Corurile tale</h2>
          <p className="hint">Înscrierea nu cere aprobare. La final, reprezentantul alege corurile care participă și primești o notificare.</p>
          <div className="ev-coruri">
            {coruri.length === 0 && <p className="muted">Niciunul din corurile tale nu se încadrează în condițiile evenimentului.</p>}
            {coruri.map((c) => {
              const i = inscrieriCor.find((x) => x.cor_id === c.id)
              const activa = i && i.stare !== 'retras'
              return (
                <div key={c.id} className="ev-cor">
                  <div>
                    <strong>{c.denumire}</strong>
                    <div className="meta">{activa ? `${i.coristi.length} coriști înscriși${i.video_link ? ' · video trimis' : ''}` : c.nr_coristi !== undefined ? `${c.nr_coristi} coriști confirmați` : ''}</div>
                  </div>
                  <div className="row-actions">
                    {activa && eticheta(i.stare)}
                    {deschise && !activa && <button type="button" className="btn btn-primary" onClick={() => setFormular({ cor: c, inscriere: null, tip: 'inscriere' })}>Înscrie corul</button>}
                    {deschise && i?.stare === 'inscris' && (
                      <>
                        <button type="button" className="btn btn-small btn-outline" onClick={() => setFormular({ cor: c, inscriere: i, tip: 'inscriere' })}>Modifică</button>
                        <button type="button" className="btn btn-small btn-outline danger" disabled={ocupat} onClick={() => retrage(i, `Corul „${c.denumire}” nu mai apare printre înscriși. Te poți înscrie din nou cât înscrierile sunt deschise.`)}>Retrage</button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {m.mod === 'asignare' && (
        <section className="card">
          <h2>Corurile tale alese de reprezentant</h2>
          <p className="hint">Confirmă participarea (și coriștii) sau spune pe scurt de ce nu puteți participa.</p>
          <div className="ev-coruri">
            {inscrieriCor.map((i) => (
              <div key={i.id} className="ev-cor">
                <div>
                  <strong>{i.cor}</strong>
                  <div className="meta">{i.stare === 'acceptat' ? `${i.coristi.length} coriști` : i.stare === 'refuzat' ? `motiv: ${i.motiv}` : 'așteaptă răspunsul tău'}</div>
                </div>
                <div className="row-actions">
                  {eticheta(i.stare)}
                  {!['desfasurare', 'incheiat', 'anulat'].includes(m.etapa) && (
                    <>
                      <button type="button" className="btn btn-small btn-primary" onClick={() => setFormular({ cor: { id: i.cor_id, denumire: i.cor }, inscriere: i, tip: 'accept' })}>
                        {i.stare === 'acceptat' ? 'Modifică coriștii' : 'Confirm participarea'}
                      </button>
                      {i.stare !== 'refuzat' && <button type="button" className="btn btn-small btn-outline" onClick={() => setRefuz(i)}>Nu putem participa</button>}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {m.mod === 'dirijori' && (
        <section className="card">
          <h2>Înscrierea ta</h2>
          <p className="hint">Te înscrii tu, nu corul. La final, reprezentantul confirmă participanții.</p>
          <div className="ev-cor">
            <div>{inscriereaMea && inscriereaMea.stare !== 'retras' ? eticheta(inscriereaMea.stare) : <span className="muted">Nu ești înscris.</span>}</div>
            <div className="row-actions">
              {deschise && (!inscriereaMea || inscriereaMea.stare === 'retras') && (
                <button type="button" className="btn btn-primary" disabled={ocupat} onClick={() => actiune('inscrie_dirijor', { p_ev: id }, 'Te-ai înscris. Primești o notificare când se confirmă participanții.')}>Mă înscriu</button>
              )}
              {deschise && inscriereaMea?.stare === 'inscris' && (
                <button type="button" className="btn btn-small btn-outline danger" disabled={ocupat} onClick={() => retrage(inscriereaMea, 'Nu mai apari printre înscriși. Te poți înscrie din nou cât înscrierile sunt deschise.')}>Retrage înscrierea</button>
              )}
            </div>
          </div>
        </section>
      )}

      {formular && (
        <FormularInscriere ev={e} m={m} {...formular} onInchide={() => setFormular(null)}
          onSalvat={async (mesaj) => { setFormular(null); await incarca().catch(() => {}); anunta({ titlu: 'Gata', text: mesaj }) }} />
      )}
      {refuz && (
        <Refuz inscriere={refuz} onInchide={() => setRefuz(null)}
          onSalvat={async () => { setRefuz(null); await incarca().catch(() => {}); anunta({ titlu: 'Gata', text: 'Reprezentantul a fost anunțat.' }) }} />
      )}
    </>
  )
}

// Înscrierea unui cor (sau confirmarea unui cor ales): coriștii, materialul video (dacă e jurizare), programul.
function FormularInscriere({ ev, m, cor, inscriere, tip, onInchide, onSalvat }) {
  const { anunta } = useDialog()
  const [coristi, setCoristi] = useState(null)
  const [alesi, setAlesi] = useState(inscriere?.coristi?.length ? inscriere.coristi : null)
  const [link, setLink] = useState(inscriere?.video_link || '')
  const [program, setProgram] = useState(inscriere?.program || '')
  const [ocupat, setOcupat] = useState(false)
  const max = m.max_coristi_cor

  useEffect(() => {
    incarcaCoristiConfirmati(cor.id)
      .then((l) => {
        setCoristi(l)
        setAlesi((a) => a || l.slice(0, max || l.length).map((k) => k.id))
      })
      .catch(() => setCoristi([]))
  }, [cor.id, max])

  const lista = alesi || []
  const comuta = (k) => setAlesi(lista.includes(k) ? lista.filter((x) => x !== k) : [...lista, k])
  const cuVideo = tip === 'inscriere' && m.jurizare
  const linkOk = linkVideoValid(link)

  async function trimite() {
    setOcupat(true)
    const { error } =
      tip === 'accept'
        ? await supabase.rpc('raspunde_asignare', { p_inscriere: inscriere.id, p: { accept: true, coristi: lista } })
        : await supabase.rpc('inscrie_cor', { p_ev: ev.id, p_cor: cor.id, p: { coristi: lista, video_sursa: 'link', video_link: link.trim(), program } })
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut trimite', text: mesajEroare(error), ton: 'eroare' })
    else onSalvat(tip === 'accept' ? 'Participarea a fost confirmată. Reprezentantul a fost anunțat.' : inscriere ? 'Înscrierea a fost actualizată.' : 'Corul a fost înscris. Primești o notificare când reprezentantul alege participanții.')
  }

  const embed = cuVideo && linkOk ? adresaRedare(link) : null
  return (
    <Fisa eticheta={tip === 'accept' ? 'Confirmă participarea' : 'Înscrie corul'} titlu={`${cor.denumire} · ${ev.nume}`} sub={[dataScurta(ev.data), loc(ev)].filter(Boolean).join(' · ')} onInchide={onInchide} latime={860}>
      <div className="ev-niv">
        <div className="ev-niv-t"><strong>① Coriști care participă</strong><span className="hint">{lista.length} bifați{max ? ` · maxim ${max} pe cor` : ''}</span></div>
        <div className="alert alert-info">
          La teste se pot bifa toți coriștii confirmați. La lansare vor putea fi bifați doar cei cu acordul GDPR semnat.
        </div>
        {!coristi ? <p className="muted">Se încarcă…</p> : coristi.length === 0 ? <p className="muted">Corul nu are încă niciun corist confirmat.</p> : (
          <div className="ev-coristi">
            {coristi.map((k) => (
              <label key={k.id} className={`bifa-chip${lista.includes(k.id) ? ' on' : ''}`}>
                <input type="checkbox" checked={lista.includes(k.id)} onChange={() => comuta(k.id)} />
                {[k.nume, k.prenume].filter(Boolean).join(' ') || 'Corist fără nume'}
              </label>
            ))}
          </div>
        )}
        {coristi?.length > 0 && (
          <div className="row-actions">
            <button type="button" className="btn btn-small btn-outline" onClick={() => setAlesi(coristi.slice(0, max || coristi.length).map((k) => k.id))}>Bifează {max && coristi.length > max ? `primii ${max}` : 'toți'}</button>
            <button type="button" className="btn btn-small btn-outline" onClick={() => setAlesi([])}>Debifează toți</button>
          </div>
        )}
      </div>

      {cuVideo && (
        <div className="ev-niv">
          <div className="ev-niv-t"><strong>② Material video</strong><span className="hint">obligatoriu · evenimentul are jurizare</span></div>
          <div className="ev-chips">
            <span className="ev-chip on"><span className="ev-chip-b" aria-hidden="true">✓</span>Link YouTube / Vimeo</span>
            <span className="ev-chip blocat" title="Vine într-o etapă următoare">⬆ Încarcă fișier · în curând</span>
          </div>
          <label className="ev-camp">
            <span>Link către video (nelistat)</span>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" inputMode="url" />
          </label>
          {link.trim() && (linkOk ? <div className="alert alert-ok">Link valid. Videoul trebuie să rămână accesibil până la încheierea jurizării.</div> : <div className="alert alert-err">Linkul trebuie să fie de pe YouTube sau Vimeo.</div>)}
          {embed && <div className="ev-video mic"><iframe src={embed} title="Previzualizare video" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>}
          <p className="hint">Varianta finală: încarci fișierul direct aici (MP4); ajunge în arhiva organizației și îl vede doar juriul, prin platformă.</p>
        </div>
      )}

      {tip === 'inscriere' && (
        <label className="ev-camp">
          <span>{cuVideo ? '③' : '②'} Program prezentat (opțional)</span>
          <textarea rows={3} maxLength={1000} value={program} onChange={(e) => setProgram(e.target.value)} placeholder="Piesele, compozitorii…" />
        </label>
      )}

      <div className="ev-set-jos">
        <button type="button" className="btn btn-outline" onClick={onInchide}>Renunță</button>
        <button type="button" className="btn btn-primary" disabled={ocupat || !lista.length || (cuVideo && !linkOk)} onClick={trimite}>
          {ocupat ? 'Se trimite…' : tip === 'accept' ? 'Confirm participarea' : inscriere ? 'Salvează înscrierea' : 'Trimite înscrierea'}
        </button>
      </div>
    </Fisa>
  )
}

function Refuz({ inscriere, onInchide, onSalvat }) {
  const { anunta } = useDialog()
  const [motiv, setMotiv] = useState('')
  const [ocupat, setOcupat] = useState(false)
  async function trimite() {
    setOcupat(true)
    const { error } = await supabase.rpc('raspunde_asignare', { p_inscriere: inscriere.id, p: { accept: false, motiv } })
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut trimite', text: mesajEroare(error), ton: 'eroare' })
    else onSalvat()
  }
  return (
    <Fisa eticheta="Nu putem participa" titlu={inscriere.cor} onInchide={onInchide} latime={560}>
      <label className="ev-camp">
        <span>Motivul, pe scurt</span>
        <textarea rows={3} maxLength={500} value={motiv} onChange={(e) => setMotiv(e.target.value)} placeholder="De exemplu: avem examene în acea săptămână." />
      </label>
      <div className="ev-set-jos">
        <button type="button" className="btn btn-outline" onClick={onInchide}>Renunță</button>
        <button type="button" className="btn btn-primary" disabled={ocupat || !motiv.trim()} onClick={trimite}>Trimite răspunsul</button>
      </div>
    </Fisa>
  )
}
