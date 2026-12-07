import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { STATUS_COR, incarcaCoruriMele } from '../lib/coruri.js'
import { StatusCor } from './coruri/CoruriMele.jsx'

// Pașii dirijorului; „gata” se calculează din corurile lui.
function pasi(coruri) {
  const trimis = coruri.some((c) => c.status !== 'ciorna')
  const confirmat = coruri.some((c) => c.status === 'confirmat')
  return [
    { titlu: 'Contul tău', text: 'Creat și activ', gata: true },
    { titlu: 'Datele tale', text: 'Completate', gata: true },
    { titlu: 'Adaugi corul', text: 'Datele corului, într-un singur formular', gata: trimis },
    { titlu: 'Adaugi coriștii', text: 'Minimum un corist, în aceeași cerere', gata: trimis },
    { titlu: 'Reprezentantul confirmă', text: 'Corul și coriștii, împreună', gata: confirmat },
  ]
}

function CorurileTale({ coruri }) {
  return (
    <section className="card plx-sectiune" aria-labelledby="corurile">
      <div className="cap-sectiune">
        <h2 id="corurile">Corurile tale</h2>
        <Link className="btn btn-outline btn-small" to="/platforma/coruri/nou">Adaugă alt cor</Link>
      </div>
      <ul className="lista-coruri">
        {coruri.map((c) => (
          <li key={c.id}>
            <div>
              <Link className="lk" to={`/platforma/coruri/${c.id}`}>{c.denumire}</Link>
              <div className="meta">{STATUS_COR[c.status]?.text}</div>
            </div>
            <StatusCor status={c.status} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Reprezentant() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    supabase.rpc('reprezentanti_zonali_ai_mei').then(({ data }) => setRows(data || []))
  }, [])

  return (
    <section className="card plx-sectiune" aria-labelledby="rz">
      <h2 id="rz">Reprezentantul tău zonal</h2>
      {rows === null && <p className="muted">Se încarcă…</p>}
      {rows?.length === 0 && <p className="muted">Județul tău nu este încă într-o regiune. Un admin îl va atribui.</p>}
      {rows?.map((r, i) =>
        r.nume ? (
          <div key={i} className="plx-rz">
            <strong>{r.nume}</strong>
            <span className="meta">{r.regiune}</span>
            <span>{r.telefon || '—'}</span>
            <a className="lk" href={`mailto:${r.email}`}>{r.email}</a>
          </div>
        ) : (
          <p key={i} className="muted">Regiunea {r.regiune} nu are încă un reprezentant zonal numit.</p>
        ),
      )}
    </section>
  )
}

// Acasă pentru dirijor (macheta D2): prima acțiune este corul, apoi pașii și reprezentantul zonal.
export default function AcasaDirijor() {
  const { profil } = useAuth()
  const [coruri, setCoruri] = useState(null)
  useEffect(() => {
    document.title = 'Acasă · Cantus Mundi'
    incarcaCoruriMele()
      .then(setCoruri)
      .catch(() => setCoruri([]))
  }, [])
  if (coruri === null) return <p className="muted">Se încarcă…</p>
  const trimise = coruri.filter((c) => c.status !== 'ciorna')
  return (
    <>
      <header className="pl-head">
        <h1>Bună, {profil.prenume || profil.nume}</h1>
        <p>{trimise.length ? 'Contul tău de dirijor este activ.' : 'Contul tău de dirijor este activ. Urmează corul tău.'}</p>
      </header>

      {trimise.length === 0 && (
        <section className="card plx-primul" aria-labelledby="primul">
          <div>
            <h2 id="primul">{coruri.length ? 'Continuă ciorna corului tău' : 'Adaugă primul tău cor'}</h2>
            <p>Completezi datele corului și lista coriștilor. Reprezentantul zonal le confirmă împreună, iar după confirmare se deblochează evenimentele și materialele.</p>
          </div>
          <Link className="btn btn-primary" to={coruri.length ? `/platforma/coruri/${coruri[0].id}/editeaza` : '/platforma/coruri/nou'}>
            {coruri.length ? 'Continuă ciorna' : 'Adaugă cor'}
          </Link>
        </section>
      )}
      {coruri.length > 0 && <CorurileTale coruri={coruri} />}

      <section className="card plx-sectiune" aria-labelledby="pasi">
        <h2 id="pasi">Pașii tăi</h2>
        <ol className="plx-lista-pasi">
          {pasi(coruri).map((p, i) => (
            <li key={p.titlu} className={p.gata ? 'gata' : ''}>
              <span className="nr" aria-hidden="true">{p.gata ? '✓' : i + 1}</span>
              <div><strong>{p.titlu}</strong><div className="meta">{p.text}</div></div>
            </li>
          ))}
        </ol>
      </section>

      <div className="plx-doua">
        <Reprezentant />
        <section className="card plx-sectiune" aria-labelledby="disp">
          <h2 id="disp">Disponibil acum</h2>
          <p className="muted">Corurile mele și Cursurile de formare (în curând). Evenimentele și materialele se deblochează după ce reprezentantul zonal îți confirmă corul.</p>
        </section>
      </div>
    </>
  )
}
