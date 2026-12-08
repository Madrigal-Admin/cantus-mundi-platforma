import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSite } from '../components/SiteContext.jsx'
import { useAuth, ROLURI, etichetaRol, esteRolAdmin } from '../auth/AuthContext.jsx'
import { numeAfisat, initiale } from '../lib/nume.js'
import { menuPentru } from './menu.js'
import { Icon } from './Icon.jsx'
import { DatePropiiPrima } from './DatePropii.jsx'
import Clopotel from '../components/Clopotel.jsx'
import Alege from '../components/Alege.jsx'
import { numarDeRezolvat } from '../lib/admin.js'

export default function Shell() {
  const { profil, user, esteAdmin, esteReprezentant, trebuieDate, iesire } = useAuth()
  const { settings } = useSite()
  const brand = settings.brand || {}
  const [deschis, setDeschis] = useState(false)
  const [previzualizare, setPrevizualizare] = useState(null)
  const [pliate, setPliate] = useState({})
  const location = useLocation()

  // Un cont de admin care nu este aprobat nu primește meniul de admin.
  const rolReal = profil && (profil.status === 'aprobat' || !esteRolAdmin(profil.rol)) ? profil.rol : 'dirijor'
  const rolMeniu = esteAdmin && previzualizare ? previzualizare : rolReal
  const meniu = useMemo(() => menuPentru(rolMeniu), [rolMeniu])

  const [deRezolvat, setDeRezolvat] = useState(0)
  const staff = esteAdmin || esteReprezentant

  useEffect(() => setDeschis(false), [location.pathname])
  // Câte coruri cer acțiunea contului (insigna de la „Coruri”), reîmprospătat la fiecare schimbare de pagină.
  useEffect(() => {
    if (!staff || !profil) return
    numarDeRezolvat()
      .then(setDeRezolvat)
      .catch(() => setDeRezolvat(0))
  }, [staff, profil, location.pathname])

  if (!profil)
    return (
      <div className="boot">
        <p>Profilul nu a putut fi încărcat. Dacă ai creat contul recent, reîncarcă pagina.</p>
      </div>
    )
  if (trebuieDate) return <DatePropiiPrima />

  const link = (it) => (
    <NavLink key={it.id} to={it.path} end={it.end} title={it.label} className={({ isActive }) => `${isActive ? 'on' : ''} ${it.soon ? 'soon' : ''}`.trim()}>
      <Icon name={it.icon} />
      <span className="pl-lbl">{it.label}</span>
      {it.dupaConfirmare && <Icon name="lock" className="pl-st" label="Se deblochează după confirmare" />}
      {it.soon && !it.dupaConfirmare && <Icon name="clock" className="pl-st" label="În curând" />}
      {it.badge === 'de_rezolvat' && deRezolvat > 0 && <span className="pl-badge" title="Coruri care cer acțiunea ta">{deRezolvat}</span>}
    </NavLink>
  )

  return (
    <div className="plx">
      <button className="pl-toggle" aria-expanded={deschis} aria-controls="pl-meniu" onClick={() => setDeschis(!deschis)}>
        {deschis ? 'Închide meniul' : 'Meniul platformei'}
      </button>

      <aside id="pl-meniu" className={`pl-side ${deschis ? 'open' : ''}`} aria-label="Meniu platformă">
        <Link to="/platforma" className="pl-logo" aria-label="Cantus Mundi – Acasă">
          <img src={brand.logo_url || '/brand/logo-cantus-mundi.png'} alt="Cantus Mundi" />
        </Link>
        <span className="pl-role">{etichetaRol(rolMeniu)}</span>
        <nav>
          {meniu.map((el) =>
            el.grup ? (
              <div key={el.grup}>
                <button className="pl-grp" aria-expanded={!pliate[el.grup]} onClick={() => setPliate({ ...pliate, [el.grup]: !pliate[el.grup] })}>
                  <span>{el.grup}</span>
                  <span aria-hidden="true">{pliate[el.grup] ? '+' : '–'}</span>
                </button>
                {!pliate[el.grup] && el.items.map(link)}
              </div>
            ) : (
              link(el)
            ),
          )}
        </nav>

        <div className="pl-user">
          {esteAdmin && (
            <div className="pl-viewas">
              <label htmlFor="vezi-ca">Vezi ca</label>
              <Alege
                id="vezi-ca"
                value={previzualizare || ''}
                onChange={(v) => setPrevizualizare(v || null)}
                optiuni={[
                  { valoare: '', eticheta: 'Admin General (eu)' },
                  { valoare: 'reprezentant_zonal', eticheta: ROLURI.reprezentant_zonal },
                  { valoare: 'dirijor', eticheta: ROLURI.dirijor },
                  { valoare: 'corist', eticheta: ROLURI.corist },
                ]}
              />
            </div>
          )}
          <NavLink to="/platforma/profil" className={({ isActive }) => (isActive ? 'on' : '')}>
            <span className="pl-av" aria-hidden="true">{initiale(profil, user.email)}</span>
            <span className="pl-nume"><span>{numeAfisat(profil) || user.email}</span><small>Profilul meu</small></span>
          </NavLink>
          <button className="pl-out" onClick={iesire}>Ieși din cont</button>
        </div>
      </aside>

      <div className="pl-main">
        <div className="pl-top">
          <Clopotel />
        </div>
        {esteAdmin && previzualizare && (
          <div className="pl-preview" role="status">
            Previzualizezi meniul pentru <strong>{ROLURI[previzualizare]}</strong>. Drepturile reale rămân cele de Admin General.{' '}
            <button className="link-btn" onClick={() => setPrevizualizare(null)}>Revino la meniul tău</button>
          </div>
        )}
        {profil.status !== 'aprobat' && (
          <div className="pl-preview" role="status">
            Contul tău este <strong>dezactivat</strong>. Pentru reactivare, scrie-i reprezentantului regiunii tale.
          </div>
        )}
        <Outlet />
      </div>
    </div>
  )
}
