import { useAuth } from '../../auth/AuthContext.jsx'
import { InCurand } from '../pages.jsx'

// Secțiunea „Coruri”: deocamdată construită doar pentru dirijori; adminii văd „în curând” (Lotul 3).
export function DoarDirijor({ children }) {
  const { profil } = useAuth()
  return profil.rol === 'dirijor' ? children : <InCurand />
}
