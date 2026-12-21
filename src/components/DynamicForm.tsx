import type { Campo, Respuestas } from '../lib/forms'

type Props = {
  campos: Campo[]
  valores: Respuestas
  onCambio: (key: string, valor: string | boolean) => void
  deshabilitado?: boolean
  idBase: string
}

// Dibuja un formulario a partir de la lista de campos de una plantilla.
export default function DynamicForm({ campos, valores, onCambio, deshabilitado, idBase }: Props) {
  return (
    <div className="grid2">
      {campos.map((c) => {
        const id = `${idBase}-${c.key}`
        const valor = valores[c.key]
        if (c.type === 'checkbox') {
          return (
            <div key={c.key} style={{ gridColumn: '1 / -1' }}>
              <label className="campo-check" htmlFor={id}>
                <input id={id} type="checkbox" checked={valor === true} disabled={deshabilitado}
                  onChange={(e) => onCambio(c.key, e.target.checked)} />
                <span>{c.label}{c.required && <span className="req" aria-hidden="true"> *</span>}</span>
              </label>
              {c.help && <p className="ayuda">{c.help}</p>}
            </div>
          )
        }
        return (
          <div className="campo" key={c.key} style={c.type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
            <label htmlFor={id}>{c.label}{c.required && <span className="req" aria-hidden="true"> *</span>}</label>
            {c.type === 'textarea' ? (
              <textarea id={id} value={String(valor ?? '')} disabled={deshabilitado} required={c.required} maxLength={2000}
                onChange={(e) => onCambio(c.key, e.target.value)} />
            ) : c.type === 'select' ? (
              <select id={id} value={String(valor ?? '')} disabled={deshabilitado} required={c.required}
                onChange={(e) => onCambio(c.key, e.target.value)}>
                <option value="">Elige una opción…</option>
                {(c.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <input id={id} value={String(valor ?? '')} disabled={deshabilitado} required={c.required}
                type={c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'}
                step={c.type === 'number' ? 'any' : undefined} inputMode={c.type === 'number' ? 'decimal' : undefined}
                onChange={(e) => onCambio(c.key, e.target.value)} />
            )}
            {c.help && <span className="ayuda">{c.help}</span>}
          </div>
        )
      })}
    </div>
  )
}
