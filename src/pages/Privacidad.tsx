import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import Pie from '../components/Pie'
import { PRIVACIDAD } from '../config'

// El texto se edita en src/config.ts (objeto PRIVACIDAD).
export default function Privacidad() {
  return (
    <>
      <header className="contenedor barra">
        <Logo />
        <div className="acciones"><ThemeToggle /><Link className="btn btn-sec" to="/">Volver al sitio</Link></div>
      </header>
      <main className="contenedor" style={{ maxWidth: 760, paddingBottom: 48 }}>
        <h1 style={{ margin: '40px 0 8px' }}>Aviso de privacidad</h1>
        <p className="mu">Última actualización: {PRIVACIDAD.actualizado}</p>
        {PRIVACIDAD.provisional && (
          <p className="tarjeta aviso-prov" role="note">
            Borrador provisional: este texto está pendiente de revisión y aprobación por la oficina y su asesoría legal.
          </p>
        )}
        {PRIVACIDAD.secciones.map((s) => (
          <section key={s.titulo} style={{ marginTop: 28 }}>
            <h2 style={{ fontSize: '1.7rem', marginBottom: 8 }}>{s.titulo}</h2>
            <p className="mu">{s.texto}</p>
          </section>
        ))}
      </main>
      <Pie />
    </>
  )
}
