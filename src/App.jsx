import { useEffect, useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import { supabaseConfigured } from './lib/supabase.js'
import { fetchSettings } from './lib/content.js'
import { SiteContext } from './components/SiteContext.jsx'
import Layout from './components/Layout.jsx'
import { PageView, NewsArticle, NotFound } from './pages/Pages.jsx'
import { ContLayout, Login, Inregistrare, Invitatie, Resetare, ParolaNoua } from './pages/cont/Cont.jsx'
import { AuthProvider } from './auth/AuthContext.jsx'
import { DialogProvider } from './components/Dialog.jsx'
import Protejat from './auth/Protejat.jsx'
import DoarStaff from './auth/DoarStaff.jsx'
import Shell from './platforma/Shell.jsx'
import { Index, InCurand } from './platforma/pages.jsx'
import { Profil } from './platforma/DatePropii.jsx'
import { Coruri, CorulDupaRol, DoarDirijor } from './platforma/coruri/index.jsx'
import FormularCor from './platforma/coruri/FormularCor.jsx'
import ListaDirijori from './platforma/dirijori/ListaDirijori.jsx'
import FisaDirijor from './platforma/dirijori/FisaDirijor.jsx'
import { Calendar, PaginaEveniment } from './platforma/evenimente/index.jsx'
import Jurizare from './platforma/evenimente/Jurizare.jsx'
import Clasament from './platforma/evenimente/Clasament.jsx'
import Dashboard from './platforma/dashboard/Dashboard.jsx'
import { Conturi } from './platforma/Conturi.jsx'
import { Regiuni } from './platforma/Regiuni.jsx'

// Aplică culorile din baza de date (setari_site.design) ca variabile CSS.
function applyDesign(design = {}) {
  const root = document.documentElement
  for (const [k, v] of Object.entries(design)) root.style.setProperty(`--${k}`, v)
}

export default function App() {
  const [state, setState] = useState({ loading: true, settings: null, error: null })

  useEffect(() => {
    if (!supabaseConfigured) {
      setState({ loading: false, settings: null, error: new Error('Lipsesc variabilele VITE_SUPABASE_URL și VITE_SUPABASE_ANON_KEY din Netlify.') })
      return
    }
    fetchSettings()
      .then((settings) => {
        applyDesign(settings.design)
        setState({ loading: false, settings, error: null })
      })
      .catch((error) => setState({ loading: false, settings: null, error }))
  }, [])

  if (state.loading) return <div className="boot">Se încarcă…</div>
  if (state.error)
    return (
      <div className="boot">
        <h1>Site-ul nu poate fi afișat încă</h1>
        <p>{state.error.message}</p>
        <p className="small">Dacă tocmai ai configurat baza de date, verifică că ai rulat fișierele din folderul supabase/migrations în Supabase (SQL Editor), în ordine.</p>
      </div>
    )

  return (
    <SiteContext.Provider value={{ settings: state.settings }}>
      <AuthProvider>
        <DialogProvider>
        <Routes>
          {/* Site public */}
          <Route element={<Layout />}>
            <Route index element={<PageView slug="acasa" />} />
            <Route path="noutati/:slug" element={<NewsArticle />} />
            <Route path=":slug" element={<PageView />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Pagini de cont: cadru propriu, fără meniul site-ului */}
          <Route path="cont" element={<ContLayout />}>
            <Route index element={<Login />} />
            <Route path="nou" element={<Inregistrare />} />
            <Route path="invitatie" element={<Invitatie />} />
            <Route path="resetare" element={<Resetare />} />
            <Route path="parola-noua" element={<ParolaNoua />} />
          </Route>

          {/* Platforma (cu autentificare), același cadru pentru toate rolurile */}
          <Route path="platforma" element={<Protejat><Shell /></Protejat>}>
            <Route index element={<Index />} />
            <Route path="conturi" element={<DoarStaff doarAdmin><Conturi /></DoarStaff>} />
            <Route path="regiuni" element={<DoarStaff doarAdmin><Regiuni /></DoarStaff>} />
            <Route path="profil" element={<Profil />} />
            <Route path="coruri" element={<Coruri />}>
              <Route path=":id" element={<CorulDupaRol />} />
            </Route>
            <Route path="dashboard" element={<DoarStaff><Dashboard /></DoarStaff>} />
            <Route path="dirijori" element={<DoarStaff><ListaDirijori /></DoarStaff>}>
              <Route path=":id" element={<FisaDirijor />} />
            </Route>
            <Route path="evenimente" element={<Calendar />} />
            <Route path="evenimente/:id" element={<PaginaEveniment />} />
            <Route path="evenimente/:id/jurizare" element={<DoarStaff><Jurizare /></DoarStaff>} />
            <Route path="evenimente/:id/clasament" element={<DoarStaff><Clasament /></DoarStaff>} />
            <Route path="coruri/nou" element={<DoarDirijor><FormularCor key="nou" /></DoarDirijor>} />
            <Route path="coruri/:id/editeaza" element={<DoarDirijor><FormularCor /></DoarDirijor>} />
            <Route path="*" element={<InCurand />} />
          </Route>
        </Routes>
        </DialogProvider>
      </AuthProvider>
    </SiteContext.Provider>
  )
}
