import { Link } from 'react-router-dom'
import { CONFIG } from '../config'

// Logotipo del encabezado: versión "simple" (sin la S) para tamaños pequeños, como indica la identidad.
// Tamaño mínimo digital: 96 px de ancho. Las dos imágenes se alternan según el modo claro u oscuro.
export default function Logo() {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/')

  return (
    <Link to="/" className="logo" aria-label={`${CONFIG.nombre}, inicio`}>
      <img className="on-light" src={`${base}brand/logo-simple-claro.svg`} alt="" width={104} height={72} />
      <img className="on-dark" src={`${base}brand/logo-simple-oscuro.svg`} alt="" width={104} height={72} />
      <span className="logo-nombre">
        {CONFIG.nombre}
        <small>{CONFIG.descriptor}</small>
      </span>
    </Link>
  )
}
