import { useState } from 'react'
import { INALTIME, JUDETE, LATIME } from '../../lib/harta-romania.js'

// Graficele Dashboard-ului, desenate direct (fără bibliotecă). Toate primesc numere gata calculate.

export const ROSU = '#c92e0d'
const numar = (n) => (n ?? 0).toLocaleString('ro-RO')

// Card cu antet uniform: titlu, subtitlu și, opțional, ceva în dreapta.
export function Card({ titlu, sub, dreapta, className = '', children }) {
  return (
    <section className={`card db-card ${className}`}>
      <header className="db-cap">
        <div>
          <h2>{titlu}</h2>
          {sub && <div className="db-sub">{sub}</div>}
        </div>
        {dreapta}
      </header>
      <div className="db-corp">{children}</div>
    </section>
  )
}

// Cerc împărțit pe segmente, cu legenda alături (click pe legendă = filtru).
export function Cerc({ segmente, centru, subCentru, onAlege, ales = [] }) {
  const total = segmente.reduce((s, x) => s + x.n, 0)
  let a0 = -Math.PI / 2
  const r = 52
  const arce = total
    ? segmente
        .filter((s) => s.n > 0)
        .map((s) => {
          const a1 = a0 + (2 * Math.PI * s.n) / total
          const plin = s.n === total
          const d = plin
            ? `M70 18 A52 52 0 1 1 69.99 18`
            : `M${70 + r * Math.cos(a0)} ${70 + r * Math.sin(a0)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${70 + r * Math.cos(a1 - 0.02)} ${70 + r * Math.sin(a1 - 0.02)}`
          a0 = a1
          return <path key={s.cheie} d={d} stroke={s.culoare} strokeWidth="18" fill="none" opacity={ales.length && !ales.includes(s.cheie) ? 0.3 : 1} />
        })
    : [<circle key="gol" cx="70" cy="70" r={r} stroke="#f0edea" strokeWidth="18" fill="none" />]
  return (
    <div className="db-cerc">
      <svg viewBox="0 0 140 140" role="img" aria-label={segmente.map((s) => `${s.eticheta}: ${s.n}`).join(', ')}>
        {arce}
        <text x="70" y="72" textAnchor="middle" className="db-cerc-n">{numar(centru)}</text>
        <text x="70" y="90" textAnchor="middle" className="db-cerc-sub">{subCentru}</text>
      </svg>
      <ul className="db-legenda">
        {segmente.map((s) => (
          <li key={s.cheie}>
            <button type="button" className={ales.includes(s.cheie) ? 'on' : ''} onClick={() => onAlege?.(s.cheie)} title="Click = filtrează">
              <i style={{ background: s.culoare }} aria-hidden="true" />
              <span className="nowrap-ell">{s.eticheta}</span>
              <strong>{numar(s.n)}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Bare orizontale (de exemplu: coruri pe regiuni, repertoriu).
export function Bare({ randuri, culoare = ROSU, onAlege, ales = [], gol = 'Încă nu sunt date.' }) {
  if (!randuri.length) return <p className="muted">{gol}</p>
  const max = Math.max(1, ...randuri.map((r) => r.n))
  return (
    <ul className="db-bare">
      {randuri.map((r) => {
        const continut = (
          <>
            <span className="nowrap-ell">{r.eticheta}</span>
            <span className="db-pista"><span style={{ width: `${(r.n / max) * 100}%`, background: culoare }} /></span>
            <strong>{numar(r.n)}</strong>
          </>
        )
        return (
          <li key={r.cheie ?? r.eticheta} className={ales.length && !ales.includes(r.cheie) ? 'stins' : ''}>
            {onAlege ? (
              <button type="button" onClick={() => onAlege(r.cheie)} title="Click = filtrează">{continut}</button>
            ) : (
              <div>{continut}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// Coloane verticale (coriști pe vârste).
export function Coloane({ coloane }) {
  const max = Math.max(1, ...coloane.map((c) => c.n))
  return (
    <div className="db-coloane" role="img" aria-label={coloane.map((c) => `${c.eticheta} ani: ${c.n}`).join(', ')}>
      {coloane.map((c) => (
        <div key={c.eticheta} title={`${c.eticheta} ani: ${numar(c.n)}`}>
          <span className="db-col" style={{ height: `${(c.n / max) * 100}%`, background: c.culoare }} />
          <span className="db-col-et">{c.eticheta}</span>
        </div>
      ))}
    </div>
  )
}

// Linii pe luni (coruri trimise / confirmate).
const LUNI = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'nov', 'dec']
export function Linii({ serii }) {
  const W = 360
  const H = 150
  const max = Math.max(4, ...serii.flatMap((s) => s.valori))
  const x = (i) => 16 + (i * (W - 32)) / 11
  const y = (v) => H - 24 - (v / max) * (H - 44)
  const cale = (v) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ')
  const pasi = [0, Math.round(max / 2), max]
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="db-linii" role="img" aria-label={serii.map((s) => `${s.eticheta}: ${s.valori.join(', ')}`).join('; ')}>
        {pasi.map((p) => (
          <g key={p}>
            <line x1="16" x2={W - 16} y1={y(p)} y2={y(p)} stroke="#f0edea" />
            <text x="12" y={y(p) + 3} textAnchor="end" className="db-ax">{p}</text>
          </g>
        ))}
        <path d={`${cale(serii[0].valori)} L${x(11)} ${H - 24} L${x(0)} ${H - 24} Z`} fill="rgba(201,46,13,.10)" />
        {serii.map((s) => (
          <path key={s.eticheta} d={cale(s.valori)} fill="none" stroke={s.culoare} strokeWidth="2.4" strokeDasharray={s.punctat ? '5 4' : undefined} />
        ))}
        {LUNI.map((l, i) => (
          <text key={l} x={x(i)} y={H - 6} textAnchor="middle" className="db-ax">{l}</text>
        ))}
      </svg>
      <div className="db-sub db-leg-linii">
        {serii.map((s) => (
          <span key={s.eticheta}><i style={{ borderTopColor: s.culoare, borderTopStyle: s.punctat ? 'dashed' : 'solid' }} />{s.eticheta}</span>
        ))}
      </div>
    </>
  )
}

// Harta României pe județe. valori: { abreviere: { n, ... } }; stinse: județele din afara zonei (gri).
export function Harta({ valori, stinse, ales, onAlege, detalii }) {
  const [peste, setPeste] = useState(null)
  const max = Math.max(1, ...Object.values(valori).map((v) => v.n))
  const culoare = (cod) => {
    if (stinse?.has(cod)) return '#ebe7e4'
    const n = valori[cod]?.n || 0
    // Fără coruri: roz foarte deschis. Cu coruri: roșu clar chiar și pentru unul singur, mai intens cu cât sunt mai multe.
    return n ? `rgba(201,46,13,${(0.3 + (0.7 * n) / max).toFixed(2)})` : '#f7e4de'
  }
  const text = (cod) => (stinse?.has(cod) ? '#4a4240' : (valori[cod]?.n || 0) > max * 0.45 ? '#fff' : (valori[cod]?.n || 0) ? '#4a4240' : '#b49a92')
  const d = peste && detalii(peste)
  return (
    <div className="db-harta">
      <svg viewBox={`0 0 ${LATIME} ${INALTIME}`} role="img" aria-label="Harta României: coruri pe județe">
        {Object.entries(JUDETE).map(([cod, j]) => (
          <path
            key={cod}
            d={j.d}
            fill={culoare(cod)}
            className="db-judet"
            onMouseEnter={() => setPeste(cod)}
            onMouseLeave={() => setPeste((p) => (p === cod ? null : p))}
            onClick={() => onAlege(cod)}
          >
            <title>{detalii(cod).nume}</title>
          </path>
        ))}
        {/* Conturul județului ales / peste care e mouse-ul se desenează ULTIMUL, deasupra vecinilor: halo alb + linie roșie, continuu. */}
        {[...new Set([ales, peste].filter((c) => c && c !== 'B'))].map((cod) =>
          JUDETE[cod] ? (
            <g key={`contur-${cod}`} fill="none" strokeLinejoin="round" pointerEvents="none">
              <path d={JUDETE[cod].d} stroke="#fff" strokeWidth="5" />
              <path d={JUDETE[cod].d} stroke={ROSU} strokeWidth="2.2" />
            </g>
          ) : null,
        )}
        {Object.entries(JUDETE)
          .filter(([cod]) => cod !== 'B' && cod !== 'IF')
          .map(([cod, j]) => {
            const n = stinse?.has(cod) ? 0 : valori[cod]?.n || 0
            return (
              <g key={cod} className="db-et" style={{ fill: text(cod) }}>
                <text x={j.cx} y={j.cy + (n ? 0 : 4)} textAnchor="middle" className="db-et-cod">{cod}</text>
                {n > 0 && <text x={j.cx} y={j.cy + 13} textAnchor="middle">{n}</text>}
              </g>
            )
          })}
        {/* București e prea mic pentru etichetă: cerc separat, cu număr, lângă hartă. Ilfov apare în text. */}
        <line x1={JUDETE.B.cx} y1={JUDETE.B.cy} x2={JUDETE.B.cx + 30} y2={JUDETE.B.cy + 40} stroke="#8a827d" strokeWidth="1" />
        <circle
          cx={JUDETE.B.cx + 36} cy={JUDETE.B.cy + 46} r="14" fill={culoare('B')} stroke={ROSU} strokeWidth="1.2"
          className="db-judet db-bucuresti"
          onMouseEnter={() => setPeste('B')} onMouseLeave={() => setPeste((p) => (p === 'B' ? null : p))} onClick={() => onAlege('B')}
        >
          <title>București</title>
        </circle>
        {(ales === 'B' || peste === 'B') && (
          <g fill="none" pointerEvents="none">
            <circle cx={JUDETE.B.cx + 36} cy={JUDETE.B.cy + 46} r="14" stroke="#fff" strokeWidth="5" />
            <circle cx={JUDETE.B.cx + 36} cy={JUDETE.B.cy + 46} r="14" stroke={ROSU} strokeWidth="2.2" />
          </g>
        )}
        <text x={JUDETE.B.cx + 36} y={JUDETE.B.cy + 50} textAnchor="middle" className="db-et-cod" style={{ fill: text('B'), pointerEvents: 'none' }}>
          {stinse?.has('B') ? '' : valori.B?.n || 0}
        </text>
        <text x={JUDETE.B.cx + 56} y={JUDETE.B.cy + 50} className="db-et-cod" style={{ fill: '#231f1e' }}>București</text>
        {!stinse?.has('IF') && (valori.IF?.n || 0) > 0 && (
          <text x={JUDETE.B.cx + 56} y={JUDETE.B.cy + 63} className="db-et" style={{ fill: '#4a4240' }}>Ilfov {valori.IF.n}</text>
        )}
      </svg>
      {d && (
        <div className="db-tip" role="status">
          <strong>{d.nume}</strong>
          <div className="db-sub">{d.regiune || 'fără regiune'}</div>
          <dl>
            <dt>Coruri</dt><dd>{numar(d.coruri)}</dd>
            <dt>Coriști</dt><dd>{numar(d.coristi)}</dd>
            <dt>Dirijori</dt><dd>{numar(d.dirijori)}</dd>
            <dt>Media de vârstă</dt><dd>{d.media ?? '—'}</dd>
          </dl>
          <div className="db-tip-act">{ales === peste ? 'Click = scoate filtrul' : 'Click = filtrează pe județ'}</div>
        </div>
      )}
      <div className="db-scala">
        <span>0</span>
        <span className="db-scala-bara" />
        <span>{max} {max === 1 ? 'cor' : 'coruri'}</span>
      </div>
    </div>
  )
}
