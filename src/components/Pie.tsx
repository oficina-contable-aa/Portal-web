import { Link } from 'react-router-dom'
import { CONFIG } from '../config'

export default function Pie() {
  return (
    <footer className="pie">
      <div className="contenedor fila" style={{ justifyContent: 'space-between' }}>
        <span>© {new Date().getFullYear()} {CONFIG.nombre}</span>
        <Link to="/privacidad">Aviso de privacidad</Link>
      </div>
    </footer>
  )
}
