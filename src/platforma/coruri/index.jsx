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
export function Coruri() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <ListaCoruri />
  return profil.rol === 'dirijor' ? <CoruriMele /> : <InCurand />
}

// „/platforma/coruri/:id”: aceeași adresă pentru toți (și în notificări);
// Adminii văd fișa corului, dirijorul pagina corului lui.
export function CorulDupaRol() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <FisaCor />
  return profil.rol === 'dirijor' ? <PaginaCor /> : <InCurand />
}
