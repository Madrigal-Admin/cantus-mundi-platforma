import { ETAPE, etapeMod, etichetaEtapa } from '../../lib/evenimente.js'

// Eticheta etapei (aceeași pentru Admini și dirijori).
export function Etapa({ cod, mod }) {
  const e = ETAPE[cod] || ETAPE.pregatire
  return <span className={`st ${e.clasa}`}>{etichetaEtapa(cod, mod)}</span>
}

// Cronologia etapelor: cele trecute bifate, cea curentă evidențiată. sub: { cod: text mic sub etapă }.
export function Cronologie({ etapa, mod, jurizare, sub = {} }) {
  const lista = etapeMod(mod, jurizare)
  const oprit = etapa === 'amanat' || etapa === 'anulat'
  const i = lista.indexOf(etapa)
  return (
    <>
      {oprit && (
        <div className="alert alert-err" role="status">
          Evenimentul este {etapa === 'anulat' ? 'anulat' : 'amânat'}.
        </div>
      )}
      <ol className={`ev-cron${oprit ? ' oprit' : ''}`} aria-label="Etapele evenimentului">
        {lista.map((cod, k) => (
          <li key={cod} className={k < i ? 'gata' : k === i ? 'cur' : ''} aria-current={k === i ? 'step' : undefined}>
            <span className="ev-cron-p" aria-hidden="true" />
            <span className="ev-cron-t">{etichetaEtapa(cod, mod)}</span>
            {sub[cod] && <span className="ev-cron-s">{sub[cod]}</span>}
          </li>
        ))}
      </ol>
    </>
  )
}
