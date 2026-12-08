export interface DatosDecision {
  monto: number;
  score: number | null;
  banda: string | null;
  riesgoFraude: string | null;
}

/** RN-1.1 a RN-1.4: la decisión vive en el backend. */
export function decidir(solicitud: DatosDecision, fraudeRequerido: boolean, buroDegradado = false) {
  if (solicitud.riesgoFraude === 'ALTO') return { estado: 'RECHAZADA', motivo: 'Riesgo de fraude alto' };
  if (solicitud.score === null || (fraudeRequerido && solicitud.riesgoFraude === null)) return null;
  if (solicitud.monto > 500 || buroDegradado) {
    return { estado: 'REVISION_MANUAL', motivo: buroDegradado ? 'Buró degradado: revisión requerida' : 'Monto superior a USD 500' };
  }
  if (solicitud.score < 650) return { estado: 'RECHAZADA', motivo: 'Score insuficiente' };
  return { estado: 'APROBADA_AUTOMATICA', motivo: null };
}

export function tasaPorBanda(banda: string | null) {
  return ({ A: 18, B: 24, C: 32 } as Record<string, number>)[banda ?? ''] ?? 0;
}
