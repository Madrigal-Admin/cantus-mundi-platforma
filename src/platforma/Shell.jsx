import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSite } from '../components/SiteContext.jsx'
import { useAuth, ROLURI, etichetaRol, esteRolAdmin } from '../auth/AuthContext.jsx'
import { menuPentru } from './menu.js'
import { Icon } from './Icon.jsx'
import { DatePropiiPrima } from './DatePropii.jsx'
import Clopotel from '../components/Clopotel.jsx'
import MeniuCont, { PastilaVeziCa } from '../components/MeniuCont.jsx'
import { numarDeRezolvat } from '../lib/admin.js'

export default function Shell() {
  const { profil, esteAdmin, esteReprezentant, trebuieDate } = useAuth()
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

      </aside>

      <div className="pl-main">
        <div className="pl-top">
          {esteAdmin && <PastilaVeziCa previzualizare={previzualizare} onRevino={() => setPrevizualizare(null)} />}
          <Clopotel />
          <MeniuCont previzualizare={previzualizare} setPrevizualizare={setPrevizualizare} />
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
