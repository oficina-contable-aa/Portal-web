import { useState } from 'react'

type Tema = 'light' | 'dark'

const temaActual = (): Tema => {
  const guardado = document.documentElement.dataset.theme as Tema | undefined
  if (guardado) return guardado
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// Botón para cambiar entre modo claro y oscuro (se recuerda en el navegador).
export default function ThemeToggle() {
  const [tema, setTema] = useState<Tema>(temaActual)

  const cambiar = () => {
    const nuevo: Tema = tema === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nuevo
    try { localStorage.setItem('tema', nuevo) } catch { /* sin almacenamiento */ }
    setTema(nuevo)
  }

  return (
    <button type="button" className="btn btn-sec" onClick={cambiar}
      aria-label={tema === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
      {tema === 'dark' ? 'Modo claro' : 'Modo oscuro'}
    </button>
  )
}
