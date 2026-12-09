export const BANDAS = ['A', 'B', 'C', 'D'] as const;
export type BandaRiesgoTipo = (typeof BANDAS)[number];
export type EstadoPosicionTipo = 'APROBADO' | 'DESEMBOLSADO' | 'EN_MORA' | 'CANCELADO';

export const PROBABILIDAD_DEFAULT: Record<BandaRiesgoTipo, number> = {
  A: 0.02,
  B: 0.05,
  C: 0.12,
  D: 0.25,
};

export interface PosicionFinanciera {
  creditoId: string;
  monto: number;
  tasa: number;
  plazoMeses: number;
  banda: BandaRiesgoTipo;
  estado: EstadoPosicionTipo;
  saldo: number;
  pagado: number;
  diasMora: number;
}

export interface FondoCandidato {
  id: number;
  nombre: string;
  activo: boolean;
  capitalComprometido: number;
  capitalColocado: number;
  limiteExposicionPct: Record<string, number>;
  exposicionPorBanda: Record<BandaRiesgoTipo, number>;
}

export interface ResultadoTir {
  tir: number;
  calculable: boolean;
  metodo: 'NEWTON_RAPHSON' | 'BISECCION' | 'SIN_SOLUCION';
  motivo?: string;
}

export interface FlujoMes {
  mes: string;
  monto: number;
}

export interface SegmentoMorosidad {
  banda: BandaRiesgoTipo;
  saldoMora: number;
  saldoTotal: number;
  moraPct: number;
}

export interface ExposicionBanda {
  banda: BandaRiesgoTipo;
  cantidad: number;
  monto: number;
  porcentaje: number;
}

export function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula la cuota mensual fija bajo sistema francés.
 */
export function calcularCuotaFrancesa(monto: number, tasaAnualPct: number, plazoMeses: number): number {
  if (monto <= 0 || plazoMeses <= 0) return 0;
  const r = tasaAnualPct / 100 / 12;
  if (r <= 0) return monto / plazoMeses;
  return (monto * r) / (1 - Math.pow(1 + r, -plazoMeses));
}

function mesesRestantesEstimados(pos: PosicionFinanciera): number {
  if (pos.saldo <= 0 || pos.estado === 'CANCELADO') return 0;
  if (pos.monto <= 0) return Math.min(12, Math.max(1, pos.plazoMeses));
  const proporcion = Math.min(1, Math.max(0, pos.saldo / pos.monto));
  return Math.max(1, Math.ceil(proporcion * pos.plazoMeses));
}

/**
 * RN-5.4: Flujo proyectado a 12 meses = cuotas pendientes por mes × (1 − PD de la banda).
 */
export function calcularFlujoProyectado(posiciones: PosicionFinanciera[], meses = 12): FlujoMes[] {
  const totales = Array.from({ length: meses }, () => 0);

  for (const pos of posiciones) {
    if (pos.estado === 'CANCELADO' || pos.saldo <= 0) continue;
    const restantes = mesesRestantesEstimados(pos);
    const cuotaBase = calcularCuotaFrancesa(pos.monto, pos.tasa, pos.plazoMeses);
    const cuotaMinima = pos.saldo / restantes;
    const cuota = Math.max(cuotaBase, cuotaMinima);
    const factorSupervivencia = 1 - (PROBABILIDAD_DEFAULT[pos.banda] ?? 0.05);
    const flujoMensual = cuota * factorSupervivencia;

    const horizonte = Math.min(meses, restantes);
    for (let m = 0; m < horizonte; m++) {
      totales[m] += flujoMensual;
    }
  }

  return totales.map((monto, idx) => ({
    mes: `Mes ${idx + 1}`,
    monto: redondear2(monto),
  }));
}

/**
 * Construye los flujos agregados de cartera (t=0 desembolsos negativos; t>=1 cobros realizados + proyectados).
 */
export function construirFlujosCartera(posiciones: PosicionFinanciera[]): number[] {
  const activasOConHistorial = posiciones.filter((p) => p.estado !== 'APROBADO' && p.monto > 0);
  if (!activasOConHistorial.length) return [];

  let maxMes = 1;
  for (const pos of activasOConHistorial) {
    maxMes = Math.max(maxMes, Math.min(36, Math.max(1, pos.plazoMeses)));
  }

  const flujos = Array.from({ length: maxMes + 1 }, () => 0);
  for (const pos of activasOConHistorial) {
    flujos[0] -= pos.monto;
    const factorSupervivencia = 1 - (PROBABILIDAD_DEFAULT[pos.banda] ?? 0.05);

    if (pos.estado === 'CANCELADO') {
      const n = Math.min(maxMes, Math.max(1, pos.plazoMeses));
      const pagoMes = pos.pagado / n;
      for (let t = 1; t <= n; t++) flujos[t] += pagoMes;
      continue;
    }

    const restantes = Math.min(maxMes, mesesRestantesEstimados(pos));
    const cuota = Math.max(calcularCuotaFrancesa(pos.monto, pos.tasa, pos.plazoMeses), pos.saldo / Math.max(1, restantes));
    const mesesPagados = pos.pagado > 0 ? Math.min(maxMes - restantes, Math.max(1, Math.round(pos.pagado / Math.max(1, cuota)))) : 0;

    if (mesesPagados > 0) {
      const pagoHistorico = pos.pagado / mesesPagados;
      for (let t = 1; t <= mesesPagados; t++) flujos[t] += pagoHistorico;
    }

    const inicioProyeccion = mesesPagados + 1;
    for (let k = 0; k < restantes && inicioProyeccion + k <= maxMes; k++) {
      flujos[inicioProyeccion + k] += cuota * factorSupervivencia;
    }
  }

  return flujos;
}

function evaluarVan(flujos: number[], tasaMensual: number): number {
  let van = 0;
  for (let t = 0; t < flujos.length; t++) {
    van += flujos[t] / Math.pow(1 + tasaMensual, t);
  }
  return van;
}

function evaluarDerivadaVan(flujos: number[], tasaMensual: number): number {
  let dvan = 0;
  for (let t = 1; t < flujos.length; t++) {
    dvan -= (t * flujos[t]) / Math.pow(1 + tasaMensual, t + 1);
  }
  return dvan;
}

/**
 * RN-5.2: Calcula la TIR anualizada (%) con Newton-Raphson y respaldo de bisección.
 * Maneja de forma segura carteras sin flujo, sin cambio de signo o sin raíz real.
 */
export function calcularTirDesdeFlujos(flujos: number[]): ResultadoTir {
  if (flujos.length < 2) {
    return { tir: 0, calculable: false, metodo: 'SIN_SOLUCION', motivo: 'Flujos insuficientes para calcular TIR' };
  }
  const hayPositivos = flujos.some((f) => f > 0);
  const hayNegativos = flujos.some((f) => f < 0);
  if (!hayPositivos || !hayNegativos) {
    return { tir: 0, calculable: false, metodo: 'SIN_SOLUCION', motivo: 'Los flujos no presentan cambio de signo' };
  }

  // 1. Intento principal: Newton-Raphson
  let r = 0.015;
  for (let iter = 0; iter < 60; iter++) {
    const van = evaluarVan(flujos, r);
    if (!Number.isFinite(van)) break;
    if (Math.abs(van) < 1e-7) {
      const tirAnual = (Math.pow(1 + r, 12) - 1) * 100;
      if (Number.isFinite(tirAnual)) {
        return { tir: redondear2(tirAnual), calculable: true, metodo: 'NEWTON_RAPHSON' };
      }
      break;
    }
    const dvan = evaluarDerivadaVan(flujos, r);
    if (!Number.isFinite(dvan) || Math.abs(dvan) < 1e-12) break;
    const siguiente = r - van / dvan;
    if (!Number.isFinite(siguiente) || siguiente <= -0.95 || siguiente > 5) break;
    if (Math.abs(siguiente - r) < 1e-8) {
      const tirAnual = (Math.pow(1 + siguiente, 12) - 1) * 100;
      if (Number.isFinite(tirAnual)) {
        return { tir: redondear2(tirAnual), calculable: true, metodo: 'NEWTON_RAPHSON' };
      }
      break;
    }
    r = siguiente;
  }

  // 2. Respaldo: búsqueda de intervalo y bisección
  const puntos = [-0.9, -0.75, -0.5, -0.25, -0.1, 0, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5];
  let low: number | null = null;
  let high: number | null = null;
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i];
    const b = puntos[i + 1];
    const fa = evaluarVan(flujos, a);
    const fb = evaluarVan(flujos, b);
    if (Math.abs(fa) < 1e-7) {
      return { tir: redondear2((Math.pow(1 + a, 12) - 1) * 100), calculable: true, metodo: 'BISECCION' };
    }
    if (fa * fb <= 0) {
      low = a;
      high = b;
      break;
    }
  }

  if (low === null || high === null) {
    return { tir: 0, calculable: false, metodo: 'SIN_SOLUCION', motivo: 'No existe raíz real en el rango de tasas evaluado' };
  }

  let lo = low;
  let hi = high;
  let fLow = evaluarVan(flujos, lo);
  for (let iter = 0; iter < 100; iter++) {
    const mid = (lo + hi) / 2;
    const fMid = evaluarVan(flujos, mid);
    if (Math.abs(fMid) < 1e-7 || (hi - lo) / 2 < 1e-8) {
      return { tir: redondear2((Math.pow(1 + mid, 12) - 1) * 100), calculable: true, metodo: 'BISECCION' };
    }
    if (fLow * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLow = fMid;
    }
  }

  const finalMid = (lo + hi) / 2;
  return { tir: redondear2((Math.pow(1 + finalMid, 12) - 1) * 100), calculable: true, metodo: 'BISECCION' };
}

export function calcularTir(posiciones: PosicionFinanciera[]): ResultadoTir {
  const flujos = construirFlujosCartera(posiciones);
  return calcularTirDesdeFlujos(flujos);
}

/**
 * RN-5.3: Morosidad por segmento = saldo en mora / saldo total por banda A/B/C/D.
 */
export function calcularMorosidad(posiciones: PosicionFinanciera[]): {
  moraPct: number;
  saldoEnMora: number;
  saldoTotal: number;
  porSegmento: SegmentoMorosidad[];
} {
  let saldoTotalGlobal = 0;
  let saldoMoraGlobal = 0;

  const porSegmento = BANDAS.map((banda) => {
    let saldoTotal = 0;
    let saldoMora = 0;
    for (const pos of posiciones) {
      if (pos.banda !== banda || pos.estado === 'CANCELADO') continue;
      saldoTotal += pos.saldo;
      if (pos.estado === 'EN_MORA' || pos.diasMora > 0) {
        saldoMora += pos.saldo;
      }
    }
    saldoTotalGlobal += saldoTotal;
    saldoMoraGlobal += saldoMora;
    return {
      banda,
      saldoMora: redondear2(saldoMora),
      saldoTotal: redondear2(saldoTotal),
      moraPct: saldoTotal > 0 ? redondear2((saldoMora / saldoTotal) * 100) : 0,
    };
  });

  return {
    moraPct: saldoTotalGlobal > 0 ? redondear2((saldoMoraGlobal / saldoTotalGlobal) * 100) : 0,
    saldoEnMora: redondear2(saldoMoraGlobal),
    saldoTotal: redondear2(saldoTotalGlobal),
    porSegmento,
  };
}

/**
 * Exposición al riesgo por banda A/B/C/D (porcentaje del capital activo y detalle por monto/cantidad).
 */
export function calcularExposicion(posiciones: PosicionFinanciera[]): {
  exposicion: Array<{ nombre: BandaRiesgoTipo; cantidad: number }>;
  detalle: ExposicionBanda[];
} {
  const activas = posiciones.filter((p) => p.estado !== 'CANCELADO');
  const montoTotal = activas.reduce((acc, p) => acc + (p.saldo > 0 ? p.saldo : p.monto), 0);

  const detalle: ExposicionBanda[] = BANDAS.map((banda) => {
    const deBanda = activas.filter((p) => p.banda === banda);
    const monto = deBanda.reduce((acc, p) => acc + (p.saldo > 0 ? p.saldo : p.monto), 0);
    return {
      banda,
      cantidad: deBanda.length,
      monto: redondear2(monto),
      porcentaje: montoTotal > 0 ? redondear2((monto / montoTotal) * 100) : 0,
    };
  });

  return {
    exposicion: detalle.map((d) => ({ nombre: d.banda, cantidad: d.porcentaje })),
    detalle,
  };
}

/**
 * RN-5.1: Selecciona el fondo activo con mayor capital disponible que no supere
 * su límite de exposición (%) en la banda del crédito.
 */
export function seleccionarFondoDisponible(
  fondos: FondoCandidato[],
  banda: BandaRiesgoTipo,
  monto: number,
): FondoCandidato | null {
  if (monto <= 0) return null;

  const elegibles = fondos
    .filter((f) => f.activo)
    .map((f) => ({
      fondo: f,
      disponible: f.capitalComprometido - f.capitalColocado,
      limiteMontoBanda: (f.capitalComprometido * Number(f.limiteExposicionPct[banda] ?? 0)) / 100,
      exposicionActualBanda: f.exposicionPorBanda[banda] ?? 0,
    }))
    .filter(
      (item) =>
        item.disponible >= monto &&
        item.exposicionActualBanda + monto <= item.limiteMontoBanda + 1e-6,
    )
    .sort((a, b) => b.disponible - a.disponible || a.fondo.id - b.fondo.id);

  return elegibles[0]?.fondo ?? null;
}

export function bandaPorScore(score?: number): BandaRiesgoTipo {
  if (typeof score !== 'number' || Number.isNaN(score)) return 'B';
  if (score >= 750) return 'A';
  if (score >= 650) return 'B';
  if (score >= 550) return 'C';
  return 'D';
}

export function tasaPorBanda(banda: BandaRiesgoTipo): number {
  const mapa: Record<BandaRiesgoTipo, number> = { A: 18, B: 24, C: 32, D: 36 };
  return mapa[banda];
}
