/**
 * Constantes de Rutas y Endpoints del Módulo de Catálogos Maestros.
 * Conecta con CatalogosController de NestJS (requiere Authorization: Bearer <TOKEN>).
 */
export const CATALOGOS_ENDPOINTS = {
  // A) Tipos de Estructura
  ESTRUCTURAS: '/catalogos/estructuras',
  ESTRUCTURA_POR_ID: (id: number) => `/catalogos/estructuras/${id}`,
  ESTRUCTURAS_SEMBRAR: '/catalogos/estructuras/sembrar',

  // B) Unidades de Medida
  UNIDADES: '/catalogos/unidades',
  UNIDAD_POR_ID: (id: number) => `/catalogos/unidades/${id}`,
  UNIDADES_SEMBRAR: '/catalogos/unidades/sembrar',

  // C) Variedades Agrícolas
  VARIEDADES: '/catalogos/variedades',
  VARIEDAD_POR_ID: (id: number) => `/catalogos/variedades/${id}`,
  VARIEDADES_SEMBRAR: '/catalogos/variedades/sembrar'
} as const;
