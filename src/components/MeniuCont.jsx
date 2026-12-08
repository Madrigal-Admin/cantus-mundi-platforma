import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth, ROLURI, etichetaRol } from '../auth/AuthContext.jsx'
import { initiale, numeAfisat } from '../lib/nume.js'

const ROLURI_VEZI_CA = [
  ['', 'Admin General (eu)'],
  ['reprezentant_zonal', ROLURI.reprezentant_zonal],
  ['dirijor', ROLURI.dirijor],
  ['corist', ROLURI.corist],
]

// Contul, sus în dreapta, lângă notificări: „pastila” (inițiale, nume, rol) și meniul ei
// (Profilul meu, „Vezi platforma ca” doar pentru Admin General, Ieși din cont).
export default function MeniuCont({ previzualizare, setPrevizualizare }) {
  const { profil, user, esteAdmin, iesire } = useAuth()
  const [deschis, setDeschis] = useState(false)
  const ref = useRef(null)
  const nume = numeAfisat(profil) || user.email

  useEffect(() => {
    if (!deschis) return
    const afara = (e) => !ref.current?.contains(e.target) && setDeschis(false)
    const esc = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', afara)
      document.removeEventListener('keydown', esc)
    }
  }, [deschis])

  const alege = (rol) => {
    setPrevizualizare(rol || null)
    setDeschis(false)
  }

  return (
    <div className="cont" ref={ref}>
      <button type="button" className={`cont-pastila ${deschis ? 'on' : ''}`} aria-haspopup="menu" aria-expanded={deschis} aria-label={`Contul tău: ${nume}`} onClick={() => setDeschis(!deschis)}>
        <span className="cont-av" aria-hidden="true">{initiale(profil, user.email)}</span>
        <span className="cont-text">
          <span className="cont-nume">{nume}</span>
          <span className="cont-rol">{etichetaRol(profil.rol)}</span>
        </span>
        <span className="cont-sag" aria-hidden="true">▾</span>
      </button>
      {deschis && (
        <div className="cont-meniu" role="menu">
          <div className="cont-cap">
            <span className="cont-av mare" aria-hidden="true">{initiale(profil, user.email)}</span>
            <div>
              <strong>{nume}</strong>
              <div className="meta">{user.email}</div>
            </div>
          </div>
          <div className="cont-sep" />
          <Link role="menuitem" to="/platforma/profil" className="cont-it" onClick={() => setDeschis(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" /></svg>
            Profilul meu
          </Link>
          {esteAdmin && (
            <>
              <div className="cont-sep" />
              <div className="cont-grup">Vezi platforma ca</div>
              {ROLURI_VEZI_CA.map(([rol, et]) => {
                const ales = (previzualizare || '') === rol
                return (
                  <button key={rol || 'eu'} type="button" role="menuitemradio" aria-checked={ales} className={`cont-it ${ales ? 'ales' : ''}`} onClick={() => alege(rol)}>
                    {et}
                    {ales && <span className="cont-bif" aria-hidden="true">✓</span>}
                  </button>
                )
              })}
            </>
          )}
          <div className="cont-sep" />
          <button type="button" role="menuitem" className="cont-it iesire" onClick={iesire}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
            Ieși din cont
          </button>
        </div>
      )}
    </div>
  )
}

// Pastila galbenă din timpul previzualizării: arată rolul și te întoarce la contul tău.
export function PastilaVeziCa({ previzualizare, onRevino }) {
  if (!previzualizare) return null
  return (
    <span className="vezica">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" /></svg>
      <span className="vezica-text">Vezi ca: {ROLURI[previzualizare]}</span>
      <button type="button" onClick={onRevino} aria-label="Revino la contul tău" title="Revino la contul tău">✕</button>
    </span>
  )
}
