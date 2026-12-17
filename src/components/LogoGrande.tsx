import { CONFIG } from '../config'

// Logotipo principal (A&A con pluma y la S grabada en el ampersand): versión oficial para tamaños grandes.
// Respeta el espacio libre alrededor (1/3 del alto del logotipo) usando el relleno de su contenedor.
export default function LogoGrande({ ancho = 320 }: { ancho?: number }) {
  const alto = Math.round((ancho * 648) / 941)
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/')

  return (
    <>
      <img className="on-light" src={`${base}brand/logo-principal-claro.svg`} alt={CONFIG.nombre} width={ancho} height={alto} />
      <img className="on-dark" src={`${base}brand/logo-principal-oscuro.svg`} alt={CONFIG.nombre} width={ancho} height={alto} />
    </>
  )
}
