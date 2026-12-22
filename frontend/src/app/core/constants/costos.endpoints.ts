export const COSTOS_ENDPOINTS = {
  TRABAJADORES: '/costos/trabajadores',
  TRABAJADOR_POR_ID: (id: number) => `/costos/trabajadores/${id}`,
  ASISTENCIAS: '/costos/asistencias',
  ASISTENCIA_POR_ID: (id: number) => `/costos/asistencias/${id}`,
  ESTADO_PAGO: (id: number) => `/costos/asistencias/${id}/estado-pago`,
  INDIRECTOS: '/costos/indirectos',
  INDIRECTOS_PRORRATEAR: '/costos/indirectos/prorratear',
  LIQUIDACION: (idCiclo: number) => `/costos/liquidacion/${idCiclo}`,
  CONSOLIDAR: (idCiclo: number) => `/costos/liquidacion/${idCiclo}/consolidar`
} as const;

