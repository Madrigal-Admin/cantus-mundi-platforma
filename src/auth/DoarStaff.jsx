import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'

// Pagini rezervate echipei. Ceilalți sunt trimiși în prima pagină a platformei.
// Atenție: aceasta ascunde doar pagina; accesul real la date îl impune baza de date (RLS).
// `altfel`: ce vede un cont fără drept (implicit: înapoi la Acasă). Ex.: „În curând” pentru o pagină care vine și pentru dirijori.
export default function DoarStaff({ doarAdmin = false, altfel = null, children }) {
  const { esteAdmin, esteReprezentant } = useAuth()
  const ok = doarAdmin ? esteAdmin : esteAdmin || esteReprezentant
  return ok ? children : altfel || <Navigate to="/platforma" replace />
}
