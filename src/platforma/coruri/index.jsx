import { useOutlet } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext.jsx'
import { InCurand } from '../pages.jsx'
import CoruriMele from './CoruriMele.jsx'
import ListaCoruri from './ListaCoruri.jsx'
import FisaCor from './FisaCor.jsx'
import PaginaCor from './PaginaCor.jsx'

// Paginile de editare a corului: doar pentru dirijori.
export function DoarDirijor({ children }) {
  const { profil } = useAuth()
  return profil.rol === 'dirijor' ? children : <InCurand />
}

// „/platforma/coruri”: dirijorul își vede corurile; Adminii, lista tuturor corurilor trimise.
// „/platforma/coruri/:id”: pentru Admini, fișa se deschide peste listă; pentru dirijor, pagina corului lui.
export function Coruri() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  const copil = useOutlet()
  if (esteAdmin || esteReprezentant) return <ListaCoruri />
  if (profil.rol !== 'dirijor') return <InCurand />
  return copil || <CoruriMele />
}

// Ce se deschide la „/platforma/coruri/:id” (aceeași adresă și în notificări).
export function CorulDupaRol() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <FisaCor />
  return profil.rol === 'dirijor' ? <PaginaCor /> : <InCurand />
}
