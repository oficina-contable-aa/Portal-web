import { useEffect } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import Guard from './components/Guard'
import Home from './pages/Home'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import NewPassword from './pages/NewPassword'
import ClientPortal from './pages/ClientPortal'
import Admin from './pages/Admin'
import Privacidad from './pages/Privacidad'
import { supabase } from './lib/supabase'

// Mapa de páginas del sitio
export default function App() {
  const navigate = useNavigate()

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        navigate('/nueva-contrasena', { replace: true })
      }
    })

    return () => subscription.unsubscribe()
  }, [navigate])

  if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
    return (
      <div className="centro">
        <h1 style={{ fontSize: '2rem' }}>Falta la configuración</h1>
        <p className="mu">
          Crea el archivo <code>.env</code> (copia de <code>.env.example</code>) con VITE_SUPABASE_URL y
          VITE_SUPABASE_ANON_KEY, y reinicia con <code>npm run dev</code>.
        </p>
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/ingresar" element={<Login />} />
      <Route path="/olvide-contrasena" element={<ForgotPassword />} />
      <Route path="/nueva-contrasena" element={<NewPassword />} />
      <Route path="/privacidad" element={<Privacidad />} />
      <Route path="/portal" element={<Guard rol="client"><ClientPortal /></Guard>} />
      <Route path="/admin" element={<Guard rol="admin"><Admin /></Guard>} />
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
