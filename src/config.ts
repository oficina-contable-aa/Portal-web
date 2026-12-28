// ============================================================
// CONFIGURACIÓN Y TEXTOS DEL SITIO
// Aquí cambias lo que más se edita: datos de contacto, textos,
// categorías y opciones. Los textos marcados "referencia" son provisionales.
// ============================================================

export const CONFIG = {
  // Nombre según el paquete de identidad visual (el título del logotipo). Si la firma usa otro, cámbialo aquí.
  nombre: 'Alfredo Solórzano y Asociados',
  descriptor: 'Oficina contable',
  ciudad: 'Maracay, Venezuela',
  // WhatsApp de la oficina: código de país + número, sin "+" ni espacios. Ejemplo: 584141234567
  whatsapp: '584144922659',
  correoContacto: 'alfredosolorzano058@gmail.com',

  // Categorías disponibles al subir documentos
  categorias: ['SENIAT', 'IVA', 'ISLR', 'Retenciones', 'Contabilidad', 'Otros'],
  // Tamaño máximo por archivo (en MB)
  maxMB: 20,
  // Cuota de almacenamiento de referencia en GB (ej. 1 GB en plan gratuito de Supabase)
  cuotaGB: 100,
  // Extensiones permitidas para subir documentos
  extensionesPermitidas: ['.pdf', '.xlsx', '.xls', '.csv', '.doc', '.docx', '.jpg', '.jpeg', '.png'],
  // Módulos del portal: solo intercambio bidireccional de archivos y cartelera informativa
  moduloDatos: false,
  moduloControlFiscal: false,
  moduloRecursos: true,

  // ---- Opciones (se activan o desactivan aquí) ----
  // Obliga a los administradores a registrar la verificación en dos pasos.
  exigir2FAadmin: true,
  // Pide al cliente aceptar el aviso de privacidad la primera vez que entra.
  pedirAceptacionPrivacidad: false,
  // Muestra la opción de avisar por correo cuando se suben documentos
  // (requiere desplegar la función "notify-new-documents" y sus secretos).
  avisarPorCorreo: true,

  // ---- Textos del sitio público (referencia: se reemplazan luego) ----
  heroTitulo: 'Nuestra misión',
  heroTexto:
    'Acompañar a pymes, contribuyentes especiales y no especiales en el cumplimiento oportuno de sus impuestos nacionales, estadales y parafiscales, brindando una interfaz web intuitiva para el intercambio de información, la descarga de declaraciones ya procesadas y el resguardo ordenado de cada gestión contable.',
  servicios: [
    { icono: 'calculadora', titulo: 'Contabilidad', texto: ' registros, balances y estados financieros al día.' },
    { icono: 'plazos-fiscales', titulo: 'Asesoría fiscal y tributaria', texto: ' cumplimiento ante el SENIAT y otros entes públicos.' },
    { icono: 'archivo', titulo: 'Administración', texto: 'apoyo administrativo para su empresa.' },
  ],
  historiaTitulo: 'Nuestra visión',
  historiaTexto:
    'Posicionarnos como la firma contable aliada que simplifica y moderniza la relación fiscal de las empresas y contribuyentes, uniendo criterio técnico con herramientas digitales ágiles que aseguren orden, trazabilidad y acceso inmediato a cada respaldo.',

  // ---- Preguntas frecuentes del portal (referencia) ----
  preguntas: [
    { p: '¿Cómo entro al portal?', r: 'Con el correo que la oficina registró para su empresa y la contraseña que usted creó al recibir la invitación.' },
    { p: 'Olvidé mi contraseña', r: 'En la pantalla de acceso use "¿Olvidaste tu contraseña?" y le enviaremos un enlace por correo. Revise también la carpeta de spam.' },
    { p: '¿Por qué no puedo descargar mis documentos?', r: 'Si su cuenta tiene un pago pendiente, el portal le mostrará un aviso. Comuníquese con la oficina por WhatsApp para reactivarla.' },
  ],
}

// ---- Aviso de privacidad: BORRADOR PROVISIONAL ----
// Debe ser revisado y definido por la clienta con asesoría legal antes de publicarse.
export const PRIVACIDAD = {
  provisional: true,
  actualizado: '12/11/2026',
  secciones: [
    { titulo: 'Quién es responsable', texto: `${CONFIG.nombre} (Maracay, Venezuela) es responsable de los datos que se guardan en este portal. Contacto: ver la sección de contacto del sitio.` },
    { titulo: 'Qué datos se guardan', texto: 'Nombre o razón social, RIF, persona de contacto, correo, teléfono o WhatsApp, los documentos contables y fiscales que la oficina le entrega y el historial de sus descargas.' },
    { titulo: 'Para qué se usan', texto: 'Para entregarle sus documentos de forma segura, gestionar su acceso al portal y comunicarnos con usted sobre su cuenta.' },
    { titulo: 'Quién puede verlos', texto: 'Usted ve únicamente sus propios documentos. Los administradores de la oficina pueden gestionar la información de todos los clientes.' },
    { titulo: 'Servicios externos', texto: 'El portal usa servicios de terceros para funcionar: Supabase (datos y archivos), Netlify (alojamiento del sitio) y un servicio de correo para enviar avisos y recuperaciones de contraseña.' },
    { titulo: 'Cuánto tiempo se conservan', texto: '[POR DEFINIR por la oficina: tiempo de conservación de documentos y registros.]' },
    { titulo: 'Sus derechos y la baja', texto: '[POR DEFINIR por la oficina: cómo solicitar la corrección, descarga o eliminación de sus datos y a quién dirigirse.]' },
    { titulo: 'Cómo protegemos la información', texto: 'El acceso requiere usuario y contraseña, cada cliente solo accede a sus propios documentos, las descargas se hacen con enlaces temporales y el acceso de los administradores puede exigir verificación en dos pasos.' },
  ],
}

// Estatus de cliente: nombre interno -> texto visible y color
export const ESTATUS = {
  active: { label: 'Activo', clase: 'ok' },
  payment_notice: { label: 'Aviso de pago pendiente', clase: 'wa' },
  suspended: { label: 'Suspendido', clase: 'su' },
} as const
export type Estatus = keyof typeof ESTATUS

export const waLink = (mensaje: string) =>
  `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`

// ¿Sigue el número de ejemplo? (para avisar en pantalla)
export const whatsappPendiente = CONFIG.whatsapp.includes('X')

// --- Estados de período (mantenidos por compatibilidad si algún archivo los importa) ---
export type EstadoPeriodo = 'pending' | 'ready' | 'overdue' | string

export const ESTADOS_PERIODO: Record<string, { label: string; clase: string }> = {
  pending: { label: 'Pendiente', clase: 'chip-pendiente' },
  ready: { label: 'Listo', clase: 'chip-listo' },
  overdue: { label: 'Vencido', clase: 'chip-vencido' },
}

export const REGIMENES_FISCALES = [
  'IVA',
  'ISLR',
  'Retenciones',
  'Municipal',
  'Parafiscales',
] as const

export type RegimenFiscal = (typeof REGIMENES_FISCALES)[number] | string

// --- Vencimientos / Obligaciones (Due Dates) ---
export type EstadoVencimiento = 'pendiente' | 'proximo' | 'vencido' | 'cumplido' | string

export const ESTADOS_VENCIMIENTO: Record<string, { label: string; clase: string }> = {
  pendiente: { label: 'Pendiente', clase: 'chip-pendiente' },
  proximo: { label: 'Por vencer', clase: 'chip-wa' },
  vencido: { label: 'Vencido', clase: 'chip-vencido' },
  cumplido: { label: 'Cumplido', clase: 'chip-ok' },
}

// --- Plantillas (Templates) ---
export type CategoriaPlantilla = 'fiscal' | 'contable' | 'legal' | 'comunicado' | string

export const CATEGORIAS_PLANTILLA: Record<string, { label: string; clase: string }> = {
  fiscal: { label: 'Fiscal', clase: 'chip-info' },
  contable: { label: 'Contable', clase: 'chip-neutral' },
  legal: { label: 'Legal', clase: 'chip-ok' },
  comunicado: { label: 'Comunicado', clase: 'chip-wa' },
}

// --- Tipos de recurso para Cartelera informativa ---
export type TipoRecurso = 'guia' | 'plantilla' | 'normativa' | 'aviso' | string

export const TIPOS_RECURSO: Record<string, { label: string; clase?: string }> = {
  guia: { label: 'Guía', clase: 'chip-info' },
  plantilla: { label: 'Plantilla', clase: 'chip-neutral' },
  normativa: { label: 'Normativa', clase: 'chip-ok' },
  aviso: { label: 'Aviso', clase: 'chip-wa' },
}
