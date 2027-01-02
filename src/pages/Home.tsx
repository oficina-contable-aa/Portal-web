import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import Pie from '../components/Pie'
import LogoGrande from '../components/LogoGrande'
import Icono from '../components/Icono'
import { CONFIG, waLink, whatsappPendiente } from '../config'

const SOCIOS = [
  {
    nombre: 'Lic. Aura Perdomo',
    rol: 'Contabilidad, Nómina y Administración',
    resumen:
      'Asesoría contable integral, control administrativo y gestión del ciclo operativo de la empresa.',
    gestiones: [
      'Contabilidad general, conciliaciones bancarias y cierres mensuales/anuales',
      'Estados financieros, análisis de costos, presupuestos y cuentas por cobrar/pagar',
      'Nómina, prestaciones sociales, liquidaciones y aportes (IVSS, Banavih, INCES)',
      'Administración de recaudos, inventarios y preparación de soportes',
    ],
    mensajeWa: 'Hola, quisiera consultar con la Lic. Aura Perdomo sobre asesoría contable y administración.',
  },
  {
    nombre: 'Lic. Alfredo Solórzano',
    rol: 'Ciencias Fiscales y Tributación',
    resumen:
      'Gestión tributaria preventiva y operativa, cumplimiento de deberes formales y defensa administrativa.',
    gestiones: [
      'Declaraciones y planificación de ISLR, IVA, IGTF y tributos municipales',
      'Control de retenciones, libros fiscales y adecuación de facturación',
      'Diagnóstico de contingencias fiscales y estimaciones tributarias',
      'Acompañamiento en fiscalizaciones, requerimientos, solvencias y trámites',
    ],
    mensajeWa: 'Hola, quisiera consultar con el Lic. Alfredo Solórzano sobre gestión fiscal y tributaria.',
  },
] as const

// Sitio público. Todos los textos base se editan en src/config.ts
export default function Home() {
  const escribir = waLink('Hola, quisiera información sobre sus servicios.')

  return (
    <>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="barra-wrap">
        <div className="contenedor barra">
          <Logo />
          <nav className="acciones" aria-label="Principal">
            <a className="enlace-nav" href="#especialidades">Especialidades</a>
            <a className="enlace-nav" href="#servicios">Servicios</a>
            <a className="enlace-nav" href="#portal">Portal de clientes</a>
            <a className="enlace-nav" href="#nosotros">Nosotros</a>
            <a className="enlace-nav" href="#contacto">Contacto</a>
            <ThemeToggle />
            <Link to="/ingresar" className="btn btn-sec">Acceder al portal</Link>
          </nav>
        </div>
      </header>

      <main id="contenido" className="contenedor">
        {whatsappPendiente && (
          <p className="tarjeta" role="note" style={{ marginTop: 16 }}>
            Aviso para quien administra el sitio: falta poner el número de WhatsApp real en <code>src/config.ts</code>.
          </p>
        )}

        <section className="hero">
          <div>
            <p className="etiqueta">{CONFIG.ciudad}</p>
            <h1>{CONFIG.heroTitulo}</h1>
            <p className="hero-texto mu">{CONFIG.heroTexto}</p>
            <div className="fila">
              <a className="btn" href={escribir} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>
              <Link className="btn btn-sec" to="/ingresar">Acceder al portal</Link>
              <a className="btn btn-sec" href="#especialidades">Ver especialidades</a>
            </div>
          </div>
          <div className="tarjeta sello">
            <LogoGrande ancho={400} />
          </div>
        </section>

        <section id="especialidades" className="seccion" style={{ paddingTop: 24 }}>
          <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 }}>
            <div>
              <h2>Especialidades y dirección</h2>
              <p className="mu" style={{ marginTop: 6 }}>
                Atención directa por área para que cada trámite contable y fiscal tenga respaldo especializado.
              </p>
            </div>
          </div>

          <div className="grid2" style={{ gap: 20 }}>
            {SOCIOS.map((socio) => (
              <article key={socio.nombre} className="tarjeta servicio" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
                <div>
                  <span className="chip ok">{socio.rol}</span>
                  <h3 style={{ fontSize: '1.8rem', marginTop: 8 }}>{socio.nombre}</h3>
                  <p className="mu" style={{ marginTop: 6 }}>{socio.resumen}</p>
                </div>

                <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
                  {socio.gestiones.map((g) => (
                    <li key={g} style={{ fontSize: '.95rem' }}>{g}</li>
                  ))}
                </ul>

                <div style={{ marginTop: 4 }}>
                  <a
                    className="btn btn-sec btn-chico"
                    href={waLink(socio.mensajeWa)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Consultar esta área
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="servicios" className="seccion">
          <h2>Servicios complementarios</h2>
          <div className="rejilla3">
            {CONFIG.servicios.map((s) => (
              <article className="tarjeta servicio" key={s.titulo}>
                <div className="icono-servicio"><Icono nombre={s.icono} tam={44} /></div>
                <h3>{s.titulo}</h3>
                <p className="mu">{s.texto}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="portal" className="seccion">
          <h2>Portal de clientes</h2>
          <p className="mu" style={{ maxWidth: 620, marginTop: 12 }}>
            Sus documentos contables y fiscales, disponibles cuando los necesite, sin esperar mensajes ni llamadas.
          </p>
          <ol className="pasos">
            <li>
              <span className="num" aria-hidden="true"><Icono nombre="cliente" tam={28} /></span>
              <div><h3>Ingrese</h3><p className="mu">Con su correo y la contraseña que creó al recibir la invitación.</p></div>
            </li>
            <li>
              <span className="num" aria-hidden="true"><Icono nombre="archivo" tam={28} /></span>
              <div><h3>Encuentre</h3><p className="mu">Sus documentos ordenados por categoría y período.</p></div>
            </li>
            <li>
              <span className="num" aria-hidden="true"><Icono nombre="descarga" tam={28} /></span>
              <div><h3>Descargue</h3><p className="mu">Con un clic, en PDF o Excel, a cualquier hora.</p></div>
            </li>
          </ol>
          <div style={{ marginTop: 32 }}>
            {CONFIG.preguntas.map((q) => (
              <details className="pregunta" key={q.p}>
                <summary>{q.p}</summary>
                <p className="mu">{q.r}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="nosotros" className="seccion">
          <h2>{CONFIG.historiaTitulo}</h2>
          <p className="mu" style={{ maxWidth: 640, marginTop: 16 }}>{CONFIG.historiaTexto}</p>
        </section>

        <section id="contacto" className="seccion">
          <h2>Contacto</h2>
          <p className="mu" style={{ margin: '16px 0 24px' }}>{CONFIG.ciudad} · {CONFIG.correoContacto}</p>
          <a className="btn" href={escribir} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>
        </section>
      </main>

      <Pie />
    </>
  )
}
