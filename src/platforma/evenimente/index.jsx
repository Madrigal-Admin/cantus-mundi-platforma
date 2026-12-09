import { useAuth } from '../../auth/AuthContext.jsx'
import { InCurand } from '../pages.jsx'
import ListaEvenimente from './ListaEvenimente.jsx'
import CalendarDirijor from './CalendarDirijor.jsx'
import GestionareEveniment from './GestionareEveniment.jsx'
import EvenimentDirijor from './EvenimentDirijor.jsx'

// „/platforma/evenimente”: Adminii văd tot calendarul; dirijorul doar evenimentele publicate pentru el.
export function Calendar() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <ListaEvenimente />
  return profil.rol === 'dirijor' ? <CalendarDirijor /> : <InCurand />
}

// „/platforma/evenimente/:id” (aceeași adresă și în notificări).
export function PaginaEveniment() {
  const { profil, esteAdmin, esteReprezentant } = useAuth()
  if (esteAdmin || esteReprezentant) return <GestionareEveniment />
  return profil.rol === 'dirijor' ? <EvenimentDirijor /> : <InCurand />
}
