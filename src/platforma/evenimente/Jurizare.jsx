import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { mesajEroare } from '../../lib/admin.js'
import { adresaRedare, azi, citesteNota, dataScurta, incarcaEveniment, incarcaInscrieri, incarcaNote, incarcaRezumat, incarcaSetari, notaText } from '../../lib/evenimente.js'
import { useDialog } from '../../components/Dialog.jsx'
import { PageHeader } from '../pages.jsx'
import { Etapa } from './Etape.jsx'

// Jurizarea (doar membrii juriului): lista corurilor, videoul redat în pagină, nota mea și notele colegilor.
// Notele și comentariile sunt interne: dirijorii nu le văd niciodată.
export default function Jurizare() {
  const { id } = useParams()
  const { profil } = useAuth()
  const { anunta } = useDialog()
  const [d, setD] = useState(null)
  const [eroare, setEroare] = useState('')
  const [ales, setAles] = useState(null)
  const [nota, setNota] = useState('')
  const [comentariu, setComentariu] = useState('')
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [e, r, s] = await Promise.all([incarcaEveniment(id), incarcaRezumat(), incarcaSetari(id)])
    const z = r[id] || {}
    if (!e || !s?.jurizare || !z.sunt_jurat) {
      setD({ interzis: true, e })
      return
    }
    const [ins, note] = await Promise.all([incarcaInscrieri(id), incarcaNote(id)])
    setD({ e, z, s, ins: ins.filter((i) => ['inscris', 'selectat', 'neselectat'].includes(i.stare)), note })
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Jurizarea nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  const mele = useMemo(() => Object.fromEntries((d?.note || []).filter((n) => n.jurat_id === profil.id).map((n) => [n.inscriere_id, n])), [d, profil.id])

  // La încărcare: primul cor fără nota mea.
  useEffect(() => {
    if (!d?.ins || ales) return
    const primul = d.ins.find((i) => !mele[i.id]) || d.ins[0]
    if (primul) alege(primul.id)
  }, [d, mele, ales]) // eslint-disable-line react-hooks/exhaustive-deps

  function alege(inscriereId) {
    setAles(inscriereId)
    const n = mele[inscriereId]
    setNota(n ? notaText(n.nota) : '')
    setComentariu(n?.comentariu || '')
  }

  if (eroare) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!d) return <p className="muted">Se încarcă…</p>
  if (d.interzis) {
    return (
      <>
        <PageHeader titlu="Jurizare" text="Doar membrii juriului acestui eveniment pot da note." />
        <Link className="btn btn-outline" to={d.e ? `/platforma/evenimente/${id}` : '/platforma/evenimente'}>← Înapoi</Link>
      </>
    )
  }

  const { e, z, s, ins, note } = d
  const deschisa = z.etapa === 'jurizare' && (!s.note_pana_la || s.note_pana_la >= azi())
  const curent = ins.find((i) => i.id === ales)
  const aleCurentului = note.filter((n) => n.inscriere_id === ales)
  const media = aleCurentului.length ? aleCurentului.reduce((t, n) => t + Number(n.nota), 0) / aleCurentului.length : null
  const valoare = citesteNota(nota)
  const embed = adresaRedare(curent?.video_link)
  const notate = ins.filter((i) => mele[i.id]).length

  async function salveaza(urmatorul) {
    if (valoare === null) {
      anunta({ titlu: 'Nota nu e validă', text: 'Scrie o notă între 0 și 10, cu cel mult două zecimale (ex. 8,4).', ton: 'eroare' })
      return
    }
    setOcupat(true)
    const { error } = await supabase.rpc('noteaza', { p_inscriere: ales, p_nota: valoare, p_comentariu: comentariu })
    setOcupat(false)
    if (error) {
      anunta({ titlu: 'Nota nu s-a salvat', text: mesajEroare(error), ton: 'eroare' })
      return
    }
    await incarca().catch(() => {})
    if (urmatorul) {
      const i = ins.findIndex((x) => x.id === ales)
      const urm = ins.slice(i + 1).find((x) => !mele[x.id] && x.id !== ales) || ins[i + 1]
      if (urm) alege(urm.id)
    }
  }

  return (
    <>
      <div className="pl-fir"><Link className="lk" to={`/platforma/evenimente/${id}`}>← {e.nume}</Link></div>
      <PageHeader titlu={`Jurizare · ${e.nume}`} text="Notele și comentariile sunt interne. Dirijorii nu le văd niciodată.">
        <div className="row-actions">
          <Etapa cod={z.etapa} mod={z.mod} />
          <span className="ev-pastila">Ai notat {notate} din {ins.length}{s.note_pana_la ? ` · termen ${dataScurta(s.note_pana_la)}` : ''}</span>
          <Link className="btn btn-small btn-outline" to={`/platforma/evenimente/${id}/clasament`}>Clasament</Link>
        </div>
      </PageHeader>
      {!deschisa && <div className="alert alert-info">{z.etapa === 'jurizare' ? 'Termenul pentru note a trecut.' : 'Notele se pot da doar în etapa „Jurizare”.'} Poți vedea notele, dar nu le mai poți modifica.</div>}

      <div className="ev-jur">
        <nav className="card ev-jur-lista" aria-label="Corurile înscrise">
          <div className="meta">{ins.length} {ins.length === 1 ? 'cor înscris' : 'coruri înscrise'}</div>
          {ins.map((i) => (
            <button key={i.id} type="button" className={i.id === ales ? 'on' : ''} aria-current={i.id === ales ? 'true' : undefined} onClick={() => alege(i.id)}>
              <span className="nowrap-ell"><strong>{i.cor}</strong><span className="meta">{i.judet}</span></span>
              {mele[i.id] ? <span className="st st-verde">{notaText(mele[i.id].nota)}</span> : <span className="st st-gri">de notat</span>}
            </button>
          ))}
        </nav>

        {curent && (
          <div className="ev-jur-dr">
            <section className="card">
              <div className="ev-card-cap">
                <div>
                  <h2>{curent.cor} · {curent.judet}</h2>
                  <p className="hint">{[curent.tip_formatie, `${curent.nr_coristi} coriști`, curent.dirijor && `dirijor ${curent.dirijor}`].filter(Boolean).join(' · ')}</p>
                  {curent.program && <p className="hint">Program: {curent.program}</p>}
                </div>
                {curent.video_link && <a className="btn btn-small btn-outline" href={curent.video_link} target="_blank" rel="noreferrer">Deschide sursa</a>}
              </div>
              {embed ? (
                <div className="ev-video"><iframe key={embed} src={embed} title={`Video ${curent.cor}`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>
              ) : (
                <div className="ev-video gol">Videoul nu poate fi redat aici.</div>
              )}
            </section>

            <div className="ev-doua">
              <section className="card">
                <h2>Nota mea</h2>
                <div className="ev-nota">
                  <input aria-label="Nota" inputMode="decimal" value={nota} disabled={!deschisa} onChange={(ev) => setNota(ev.target.value)} placeholder="8,4" className={nota && valoare === null ? 'lipsa' : ''} />
                  <span className="hint">de la 0 la 10, cu zecimale</span>
                </div>
                <label className="ev-camp">
                  <span>Comentariu intern (opțional)</span>
                  <textarea rows={3} maxLength={1000} value={comentariu} disabled={!deschisa} onChange={(ev) => setComentariu(ev.target.value)} />
                </label>
                {deschisa && (
                  <div className="row-actions">
                    <button type="button" className="btn btn-primary" disabled={ocupat || valoare === null} onClick={() => salveaza(false)}>Salvează nota</button>
                    <button type="button" className="btn btn-outline" disabled={ocupat || valoare === null} onClick={() => salveaza(true)}>Salvează și următorul ›</button>
                  </div>
                )}
                {deschisa && <p className="hint">Poți modifica nota până la termen.</p>}
              </section>
              <section className="card">
                <h2>Notele juriului</h2>
                <p className="hint">Se văd imediat, cu tot cu comentarii.</p>
                {aleCurentului.length === 0 ? <p className="muted">Încă nu a notat nimeni.</p> : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr><th>Jurat</th><th>Notă</th><th>Comentariu</th></tr></thead>
                      <tbody>
                        {aleCurentului.map((n) => (
                          <tr key={n.jurat_id}>
                            <td>{n.jurat}{n.jurat_id === profil.id ? ' · tu' : ''}</td>
                            <td><strong>{notaText(n.nota)}</strong></td>
                            <td className="ev-com">{n.comentariu || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {media !== null && <div className="ev-media"><span className="meta">Media ({aleCurentului.length} {aleCurentului.length === 1 ? 'notă' : 'note'})</span><strong>{notaText(Math.round(media * 100) / 100)}</strong></div>}
              </section>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
