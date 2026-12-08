// Grafice mici pentru tablourile de sus ale listelor (fără bibliotecă de grafice).

// Un cadran cu un număr mare.
export function Cifra({ eticheta, n, sub }) {
  return (
    <div className="card gr-card">
      <div className="gr-titlu">{eticheta}</div>
      <div className="gr-n">{n}</div>
      {sub && <div className="meta gr-sub">{sub}</div>}
    </div>
  )
}

// O bară împărțită pe segmente (de exemplu: activ / pasiv / inactiv), cu legenda dedesubt.
export function BaraSegmente({ titlu, segmente }) {
  const total = segmente.reduce((s, x) => s + x.n, 0)
  return (
    <div className="card gr-card gr-lat">
      <div className="gr-titlu">{titlu}</div>
      <div className="gr-bara" role="img" aria-label={segmente.map((s) => `${s.eticheta}: ${s.n}`).join(', ')}>
        {total === 0 ? <span className="gr-gol" /> : segmente.filter((s) => s.n > 0).map((s) => (
          <span key={s.eticheta} style={{ width: `${(s.n / total) * 100}%`, background: s.culoare }} title={`${s.eticheta}: ${s.n}`} />
        ))}
      </div>
      <ul className="gr-legenda">
        {segmente.map((s) => (
          <li key={s.eticheta}>
            <i style={{ background: s.culoare }} aria-hidden="true" />
            <span className="nowrap-ell">{s.eticheta}</span>
            <strong>{s.n}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Bare orizontale pentru un clasament (de exemplu: județele cu cei mai mulți dirijori).
export function Clasament({ titlu, randuri, gol = 'Încă nu sunt date.' }) {
  const max = Math.max(1, ...randuri.map((r) => r.n))
  return (
    <div className="card gr-card gr-lat">
      <div className="gr-titlu">{titlu}</div>
      {randuri.length === 0 ? (
        <p className="meta">{gol}</p>
      ) : (
        <ul className="gr-clasament">
          {randuri.map((r) => (
            <li key={r.eticheta}>
              <span className="nowrap-ell">{r.eticheta}</span>
              <span className="gr-pista"><span style={{ width: `${(r.n / max) * 100}%` }} /></span>
              <strong>{r.n}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Numără valorile unui câmp și le întoarce în ordine descrescătoare: [{ eticheta, n }].
export function numara(randuri, cheie, limita = 6) {
  const m = new Map()
  for (const r of randuri) {
    const k = cheie(r)
    if (k) m.set(k, (m.get(k) || 0) + 1)
  }
  return [...m.entries()].map(([eticheta, n]) => ({ eticheta, n })).sort((a, b) => b.n - a.n).slice(0, limita)
}
