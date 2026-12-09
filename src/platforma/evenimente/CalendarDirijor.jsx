import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { STARE_INSCRIERE, azi, dataScurta, evenimenteleMele, incarcaEvenimente, ore } from '../../lib/evenimente.js'
import { PageHeader } from '../pages.jsx'
import { Etapa } from './Etape.jsx'

// Calendarul dirijorului: doar evenimentele publicate pentru corurile lui (sau pentru dirijori).
const FEL = { asignare: 'Coruri alese de reprezentant', informativ: 'Informativ', dirijori: 'Pentru dirijori' }
export default function CalendarDirijor() {
  const [date, setDate] = useState(null)
  const [eroare, setEroare] = useState('')
  const [trecute, setTrecute] = useState(false)

  useEffect(() => {
    Promise.all([incarcaEvenimente(), evenimenteleMele()])
      .then(([ev, mele]) => {
        const m = Object.fromEntries(mele.map((x) => [x.eveniment_id, x]))
        setDate(ev.filter((e) => m[e.id]).map((e) => ({ ...e, m: m[e.id] })))
      })
      .catch(() => setEroare('Calendarul nu s-a putut încărca. Reîncarcă pagina.'))
  }, [])

  const vizibile = useMemo(() => (date || []).filter((e) => (trecute ? e.data && e.data < azi() : !e.data || e.data >= azi())), [date, trecute])

  const ceAm = (m) => {
    const ale = (m.inscrieri || []).filter((i) => i.stare !== 'retras')
    if (!ale.length) return m.etapa === 'inscrieri' ? (m.mod === 'dirijori' ? 'Te poți înscrie' : `${(m.coruri_eligibile || []).length} coruri se pot înscrie`) : null
    return ale.map((i) => `${i.cor || 'Tu'}: ${(i.stare === 'asignat' ? 'așteaptă răspunsul tău' : STARE_INSCRIERE[i.stare]?.eticheta || '').toLowerCase()}`).join(' · ')
  }

  return (
    <>
      <PageHeader titlu="Calendar" text="Evenimentele deschise corurilor tale. Etapa arată ce se întâmplă acum cu fiecare.">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!trecute} className={!trecute ? 'on' : ''} onClick={() => setTrecute(false)}>Următoare</button>
          <button type="button" role="tab" aria-selected={trecute} className={trecute ? 'on' : ''} onClick={() => setTrecute(true)}>Încheiate</button>
        </div>
      </PageHeader>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!date && !eroare && <p className="muted">Se încarcă…</p>}
      {date && vizibile.length === 0 && (
        <div className="card"><p className="muted">{trecute ? 'Niciun eveniment încheiat încă.' : 'Deocamdată nu există evenimente deschise corurilor tale. Primești o notificare când apare unul.'}</p></div>
      )}
      {vizibile.length > 0 && (
        <div className="card ev-lista-d">
          {vizibile.map((e) => {
            const ce = ceAm(e.m)
            return (
              <Link key={e.id} to={`/platforma/evenimente/${e.id}`} className="ev-rand-d">
                <span className="db-ev-zi"><b>{e.data ? Number(e.data.slice(8, 10)) : '—'}</b><span>{e.data ? dataScurta(e.data).split(' ')[1] : ''}</span></span>
                <span className="ev-rand-t">
                  <strong className="nowrap-ell" title={e.nume}>{e.nume}</strong>
                  <span className="meta nowrap-ell">{[ore(e), e.localitate || e.judet, FEL[e.m.mod]].filter(Boolean).join(' · ')}</span>
                  {ce && <span className="meta nowrap-ell ev-ce" title={ce}>{ce}</span>}
                </span>
                <Etapa cod={e.m.etapa} mod={e.m.mod} />
                <span className="ev-sag" aria-hidden="true">›</span>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
