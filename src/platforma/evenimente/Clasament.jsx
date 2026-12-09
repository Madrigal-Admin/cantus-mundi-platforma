import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { mesajEroare } from '../../lib/admin.js'
import { etichetaEtapa, incarcaEveniment, incarcaInscrieri, incarcaNote, incarcaRezumat, incarcaSetari, notaText } from '../../lib/evenimente.js'
import { useDialog } from '../../components/Dialog.jsx'
import { PageHeader } from '../pages.jsx'
import { Cifra } from '../lista/Grafice.jsx'
import { Etapa } from './Etape.jsx'

// Clasamentul din mediile notelor (juriul, cine setează evenimentul și Adminul General).
// E doar o recomandare: cine setează bifează corurile care participă, apoi confirmă.
const DIFERENTA_MARE = 1.5
const SELECTIE = ['inscrieri', 'inscrieri_inchise', 'jurizare']

export default function Clasament() {
  const { id } = useParams()
  const { confirma, anunta } = useDialog()
  const [d, setD] = useState(null)
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [e, r, s] = await Promise.all([incarcaEveniment(id), incarcaRezumat(), incarcaSetari(id)])
    const z = r[id] || {}
    if (!e || !s?.jurizare || !(z.poate_seta || z.sunt_jurat)) {
      setD({ interzis: true, e })
      return
    }
    const [ins, note] = await Promise.all([incarcaInscrieri(id), incarcaNote(id)])
    setD({ e, z, s, ins: ins.filter((i) => ['inscris', 'selectat', 'neselectat'].includes(i.stare)), note })
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Clasamentul nu s-a putut încărca. Reîncarcă pagina.'))
  }, [incarca])

  const calcul = useMemo(() => {
    if (!d?.ins) return null
    const jurati = [...new Map(d.note.map((n) => [n.jurat_id, n.jurat])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'ro'))
    const randuri = d.ins
      .map((i) => {
        const ale = d.note.filter((n) => n.inscriere_id === i.id)
        const valori = ale.map((n) => Number(n.nota))
        const media = valori.length ? Math.round((valori.reduce((t, x) => t + x, 0) / valori.length) * 100) / 100 : null
        return { ...i, note: Object.fromEntries(ale.map((n) => [n.jurat_id, n.nota])), media, mare: valori.length > 1 && Math.max(...valori) - Math.min(...valori) >= DIFERENTA_MARE }
      })
      .sort((a, b) => (b.media ?? -1) - (a.media ?? -1) || a.cor.localeCompare(b.cor, 'ro'))
    // La egalitate, același loc (decide cine a setat evenimentul).
    let loc = 0
    randuri.forEach((r, k) => {
      if (k === 0 || r.media !== randuri[k - 1].media) loc = k + 1
      r.loc = r.media === null ? null : loc
    })
    return { jurati, randuri }
  }, [d])

  async function bifeaza(i, valoare) {
    setOcupat(true)
    const { error } = await supabase.rpc('selecteaza_inscrieri', { p_ev: id, p_ids: [i.id], p_selectat: valoare })
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut', text: mesajEroare(error), ton: 'eroare' })
    else await incarca().catch(() => {})
  }

  if (eroare) return <div className="alert alert-err" role="alert">{eroare}</div>
  if (!d) return <p className="muted">Se încarcă…</p>
  if (d.interzis) {
    return (
      <>
        <PageHeader titlu="Clasament" text="Clasamentul îl văd juriul, cine a setat evenimentul și Adminul General." />
        <Link className="btn btn-outline" to={d.e ? `/platforma/evenimente/${id}` : '/platforma/evenimente'}>← Înapoi</Link>
      </>
    )
  }

  const { e, z, s, ins } = d
  const { jurati, randuri } = calcul
  const poateBifa = SELECTIE.includes(z.etapa)
  const selectate = ins.filter((i) => i.stare === 'selectat').length
  const notate = randuri.filter((r) => r.media !== null).length
  const egalitati = randuri.some((r, k) => k > 0 && r.media !== null && r.media === randuri[k - 1].media)

  async function confirmaFinal() {
    if (!(await confirma({ titlu: `Confirmi cei ${selectate} participanți?`, text: 'Ceilalți înscriși devin „neselectați”. Toți dirijorii primesc o notificare. Notele nu se trimit nimănui.', buton: 'Confirmă participanții' }))) return
    setOcupat(true)
    const { error } = await supabase.rpc('confirma_participantii', { p_ev: id })
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut', text: mesajEroare(error), ton: 'eroare' })
    else {
      await incarca().catch(() => {})
      anunta({ titlu: 'Gata', text: `Participanții au fost confirmați. Etapa este acum „${etichetaEtapa('confirmate')}”.` })
    }
  }

  return (
    <>
      <div className="pl-fir"><Link className="lk" to={`/platforma/evenimente/${id}`}>← {e.nume}</Link></div>
      <PageHeader titlu={`Clasament · ${e.nume}`} text="Calculat din media notelor. Îl văd doar juriul, cine a setat evenimentul și Adminul General.">
        <div className="row-actions">
          <Etapa cod={z.etapa} mod={z.mod} />
          {z.sunt_jurat && <Link className="btn btn-small btn-outline" to={`/platforma/evenimente/${id}/jurizare`}>Jurizare</Link>}
        </div>
      </PageHeader>

      <section className="ev-cifre" aria-label="Pe scurt">
        <Cifra eticheta="Coruri notate" n={`${notate} din ${randuri.length}`} sub={`${jurati.length} ${jurati.length === 1 ? 'jurat a' : 'jurați au'} notat`} />
        <Cifra eticheta="Locuri disponibile" n={s.max_coruri || '—'} sub={s.max_coruri ? 'plafonul evenimentului' : 'fără plafon'} />
        <Cifra eticheta="Selectate acum" n={selectate} sub={poateBifa ? 'bifate în coloana „Participă”' : etichetaEtapa(z.etapa)} />
        <Cifra eticheta="Diferențe mari între jurați" n={randuri.filter((r) => r.mare).length} sub={`cel puțin ${notaText(DIFERENTA_MARE)} puncte`} />
      </section>

      <section className="card">
        <div className="ev-card-cap">
          <div>
            <h2>Clasament și selecția finală</h2>
            <p className="hint">Clasamentul e doar o recomandare. {z.poate_seta ? 'Alegi tu corurile care participă; poți bifa și în afara primelor locuri.' : 'Selecția o face cine a setat evenimentul.'}</p>
          </div>
          {z.poate_seta && poateBifa && (
            <button type="button" className="btn btn-primary" disabled={ocupat || !selectate} onClick={confirmaFinal}>Confirmă cele {selectate} coruri participante</button>
          )}
        </div>
        {randuri.length === 0 ? <p className="muted">Nu există înscrieri.</p> : (
          <div className="table-wrap">
            <table className="table ev-clas">
              <thead>
                <tr>
                  <th>#</th><th>Cor</th><th>Județ</th>
                  {jurati.map(([jid, nume]) => <th key={jid} title={nume}>{nume.split(' ').map((p, k, a) => (k < a.length - 1 ? `${p[0]}.` : p)).join(' ')}</th>)}
                  <th>Media</th><th>Participă</th>
                </tr>
              </thead>
              <tbody>
                {randuri.map((r, k) => (
                    <tr key={r.id} className={s.max_coruri && k === s.max_coruri - 1 ? 'ev-plafon' : ''}>
                      <td><strong>{r.loc ?? '—'}</strong></td>
                      <td><strong>{r.cor}</strong></td>
                      <td>{r.judet}</td>
                      {jurati.map(([jid]) => <td key={jid}>{notaText(r.note[jid])}</td>)}
                      <td>
                        <strong className="ev-medie">{notaText(r.media)}</strong>
                        {r.mare && <span className="st st-portocaliu">diferență mare</span>}
                      </td>
                      <td>
                        {r.stare === 'neselectat' ? <span className="meta">neselectat</span> : (
                          <input type="checkbox" className="ev-bifa" aria-label={`Participă: ${r.cor}`} checked={r.stare === 'selectat'}
                            disabled={!z.poate_seta || !poateBifa || ocupat} onChange={(ev) => bifeaza(r, ev.target.checked)} />
                        )}
                      </td>
                    </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="note">
          {s.max_coruri ? 'Linia roșie arată plafonul de coruri. ' : ''}La confirmare, corurile bifate trec în etapa „Coruri confirmate”, iar dirijorii primesc notificare. Notele nu se trimit nimănui.
          {egalitati && ' Există egalități: corurile cu aceeași medie au același loc, iar decizia e a celui care a setat evenimentul.'}
        </p>
      </section>
    </>
  )
}
