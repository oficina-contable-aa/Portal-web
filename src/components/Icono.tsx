// Íconos de la identidad visual (carpeta public/iconos). Son decorativos: el texto cercano dice lo mismo.
// Nombres disponibles: archivo, auditoria, calculadora, cliente, correo, crecimiento, descarga, empresa,
// factura, firma, informe, moneda, plazo, plazos-fiscales, proteccion, seguridad.
export default function Icono({ nombre, tam = 40, clase = '' }: { nombre: string; tam?: number; clase?: string }) {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/')

  return (
    <>
      <img className={`on-light ${clase}`} src={`${base}iconos/claro/${nombre}.svg`} alt="" width={tam} height={tam} aria-hidden="true" />
      <img className={`on-dark ${clase}`} src={`${base}iconos/oscuro/${nombre}.svg`} alt="" width={tam} height={tam} aria-hidden="true" />
    </>
  )
}
