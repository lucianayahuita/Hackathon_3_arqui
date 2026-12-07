/**
 * Datos simulados por servicio (mismos ejemplos que contracts/). Se usan SOLO
 * si el servicio no responde (useApi → isMock=true, badge "Simulado").
 */
import type { ModKey } from "./modules";
import type { EstadoRegistro, EventoRecibido, Registro, StatsBase } from "./types";

const ESTADOS: EstadoRegistro[] = ["PENDIENTE", "EN_PROCESO", "COMPLETADO", "COMPLETADO", "RECHAZADO"];
const NOMBRES = [
  "Solicitud Norte", "Solicitud Centro", "Pedido Urgente", "Caso Regional", "Orden Semanal",
  "Revisión Trimestral", "Alta de Cliente", "Despacho Sur",
];

function registros(n: number): Registro[] {
  return NOMBRES.map((nombre, i) => ({
    id: i + 1,
    codigo: `M${n}-${String(i + 1).padStart(4, "0")}`,
    nombre,
    estado: ESTADOS[(i + n) % ESTADOS.length],
    monto: Math.round((150 + i * 87.5 + n * 40) * 100) / 100,
    activo: true,
    creadoEn: new Date(Date.now() - (i + 1) * 36e5).toISOString(),
    actualizadoEn: new Date(Date.now() - i * 18e5).toISOString(),
  }));
}

function stats(n: number, rs: Registro[]): StatsBase {
  const porEstado = new Map<string, number>();
  rs.forEach((r) => porEstado.set(r.estado, (porEstado.get(r.estado) ?? 0) + 1));
  return {
    servicio: `Servicio M${n} (simulado)`,
    modulo: `modulo${n}`,
    total: rs.length + 1,
    activos: rs.length,
    porEstado: [...porEstado].map(([nombre, cantidad]) => ({ nombre, cantidad })),
    montoTotal: rs.reduce((a, r) => a + r.monto, 0),
    eventosRecibidos: [0, 6, 0, 6, 4, 4][n - 1],
    ultimaActualizacion: new Date().toISOString(),
  };
}

function eventos(n: number): EventoRecibido[] {
  const origen = n === 2 || n === 4 ? "modulo1" : n >= 5 ? "modulo3" : null;
  if (!origen) return [];
  return [1, 2, 3].map((i) => ({
    id: `mock-${n}-${i}`,
    tipo: i === 2 ? `${origen}.registro.estado-cambiado` : `${origen}.registro.creado`,
    origen,
    datos: { id: i, codigo: `${origen === "modulo1" ? "M1" : "M3"}-000${i}` },
    canal: i === 3 ? "http" : "kafka",
    fecha: new Date(Date.now() - i * 6e5).toISOString(),
  }));
}

export const MOCKS = Object.fromEntries(
  ([1, 2, 3, 4, 5, 6] as const).map((n) => {
    const rs = registros(n);
    return [`m${n}`, { registros: rs, stats: stats(n, rs), eventos: eventos(n) }];
  }),
) as Record<ModKey, { registros: Registro[]; stats: StatsBase; eventos: EventoRecibido[] }>;
