// Quita acentos y caracteres raros del nombre de un archivo (Storage no los admite bien).
export const limpiarNombre = (n: string) =>
  n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_')
