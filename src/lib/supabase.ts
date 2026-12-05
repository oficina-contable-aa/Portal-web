import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !key) {
  console.error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en el archivo .env')
}

// Se usan valores de relleno para que la página cargue aunque falte el .env.
export const supabase = createClient(url || 'http://localhost', key || 'sin-clave')

// Lee el mensaje de error que devuelven nuestras funciones de servidor.
export async function mensajeDeFuncion(error: unknown, porDefecto: string): Promise<string> {
  try {
    const cuerpo = await (error as { context: Response }).context.json()
    return (cuerpo.error as string) || porDefecto
  } catch {
    return porDefecto
  }
}
