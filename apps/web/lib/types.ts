/**
 * Tipos de TODOS los servicios. Deben coincidir con contracts/moduloX.md
 * y con la RESPUESTA REAL del backend (lección 1). Dueño: Axl.
 */

export type EstadoRegistro = "PENDIENTE" | "EN_PROCESO" | "COMPLETADO" | "RECHAZADO";

/** Entidad de ejemplo de la plantilla (reemplazar por la entidad real de cada módulo). */
export type Registro = {
  id: number;
  codigo: string;
  nombre: string;
  estado: EstadoRegistro;
  monto: number;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
};

export type CrearRegistro = { codigo: string; nombre: string; monto?: number };

export type EventoRecibido = {
  id: string;
  tipo: string;
  origen: string;
  datos: Record<string, unknown>;
  canal: "kafka" | "http";
  fecha: string;
};

export type Auditoria = {
  id: number;
  accion: string;
  entidad: string;
  entidadId: string;
  detalle: Record<string, unknown> | null;
  fecha: string;
};

export type Health = {
  status: "ok" | "degradado";
  servicio: string;
  modulo: string;
  db: "up" | "down";
  eventos: { modo: "kafka" | "http"; kafka: "up" | "down"; consume: string[]; planB: string[] };
  fecha: string;
};

/** Par nombre/cantidad: SIEMPRE `nombre`, nunca `modo`/`tipo`/`label` (lección 1). */
export type ConteoPorNombre = { nombre: string; cantidad: number };

/** Shape EXACTO de GET /stats en todos los servicios (ver contracts/_plantilla.md). */
export type StatsBase = {
  servicio: string;
  modulo: string;
  total: number;
  activos: number;
  porEstado: ConteoPorNombre[];
  montoTotal: number;
  eventosRecibidos: number;
  ultimaActualizacion: string;
};

// Un alias por servicio: si un /stats agrega campos, se extiende aquí (StatsM1 = StatsBase & {...}).
export type StatsM1 = StatsBase;
export type StatsM2 = StatsBase;
export type StatsM3 = StatsBase;
export type StatsM4 = StatsBase;
export type StatsM5 = StatsBase;
export type StatsM6 = StatsBase;
