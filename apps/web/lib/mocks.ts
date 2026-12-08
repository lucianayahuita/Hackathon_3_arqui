/**
 * Datos simulados de NeoLend Financial Corp. para los 6 microservicios.
 * Se usan SOLO cuando un servicio no responde (useApi → isMock=true).
 * Dueño: Axl. Usado por Axl (M1, M4, M6) y Luciana (Panel, M2, M3, M5, Auditoría).
 */
import type { ModKey } from "./modules";
import type {
  CanalConfig,
  CursoEducacion,
  DecisionScore,
  Desembolso,
  EstadoCircuitBreakerBuro,
  EstadoRegistro,
  EventoCredito,
  EventoRecibido,
  Fondo,
  MetricaSnapshot,
  ModeloScoring,
  PerfilGamificado,
  PlanPago,
  PosicionCredito,
  ProgresoCurso,
  Registro,
  SolicitudVista,
  StatsM1,
  StatsM2,
  StatsM3,
  StatsM4,
  StatsM5,
  StatsM6,
  VerificacionAuditoria,
  VerificacionFraude,
} from "./types";

const ahora = (minAtras = 0) => new Date(Date.now() - minAtras * 60_000).toISOString();

// ============================================================================
// Mocks realistas del dominio NeoLend (M1–M6)
// ============================================================================

const SOLICITUDES_M1: SolicitudVista[] = [
  {
    id: 101,
    clienteDoc: "aes256:8f41...c2a1",
    clienteNombre: "María Elena Quispe",
    canal: "APP",
    monto: 420,
    plazoMeses: 6,
    estado: "APROBADA_AUTOMATICA",
    score: 762,
    banda: "A",
    riesgoFraude: "BAJO",
    tasa: 18,
    creadoEn: ahora(45),
    decididoEn: ahora(44),
    tiempoDecisionMs: 1840,
  },
  {
    id: 102,
    clienteDoc: "aes256:3b10...9e12",
    clienteNombre: "Carlos Andrés Mamani",
    canal: "COMERCIO",
    comercioId: "COM-LPZ-14",
    monto: 1250,
    plazoMeses: 12,
    estado: "REVISION_MANUAL",
    score: 710,
    banda: "B",
    riesgoFraude: "BAJO",
    motivo: "Monto superior a USD 500: requiere validación de analista",
    tasa: 24,
    creadoEn: ahora(28),
  },
  {
    id: 103,
    clienteDoc: "aes256:7d91...4f02",
    clienteNombre: "Lucía Fernanda Rojas",
    canal: "APP",
    monto: 300,
    plazoMeses: 4,
    estado: "DESEMBOLSADA",
    score: 685,
    banda: "B",
    riesgoFraude: "BAJO",
    tasa: 23,
    creadoEn: ahora(120),
    decididoEn: ahora(119),
    tiempoDecisionMs: 2110,
  },
  {
    id: 104,
    clienteDoc: "aes256:1a04...88b3",
    clienteNombre: "Jorge Luis Vargas",
    canal: "APP",
    monto: 480,
    plazoMeses: 6,
    estado: "RECHAZADA",
    score: 512,
    banda: "D",
    riesgoFraude: "ALTO",
    motivo: "Riesgo biométrico ALTO / Score insuficiente",
    tasa: 32,
    creadoEn: ahora(75),
    decididoEn: ahora(74),
    tiempoDecisionMs: 1620,
  },
];

const EVENTOS_CREDITO_M1: EventoCredito[] = [
  {
    id: 1,
    streamId: 101,
    version: 1,
    tipo: "SolicitudRecibida",
    datos: { monto: 420, plazoMeses: 6, canal: "APP" },
    actor: { usuario: "María Elena Quispe", rol: "SOLICITANTE" },
    fecha: ahora(45),
    hashPrevio: "GENESIS",
    hash: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    firma: "ed25519:3045022100a9f2...91b4",
  },
  {
    id: 2,
    streamId: 101,
    version: 2,
    tipo: "ScoreCalculado",
    datos: { score: 762, banda: "A", modeloVersion: "v1.0", fuenteBuro: "CACHE" },
    actor: { usuario: "ms-modulo2", rol: "SISTEMA" },
    fecha: ahora(44),
    hashPrevio: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    hash: "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
    firma: "ed25519:304402207c14...4e01",
  },
  {
    id: 3,
    streamId: 101,
    version: 3,
    tipo: "AprobadaAutomatica",
    datos: { monto: 420, tasa: 18, tiempoDecisionMs: 1840 },
    actor: { usuario: "ms-modulo1", rol: "SISTEMA" },
    fecha: ahora(44),
    hashPrevio: "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
    hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    firma: "ed25519:3045022100f81e...2c9a",
  },
];

const VERIFICACION_AUDITORIA_M1: VerificacionAuditoria = {
  valido: true,
  eventos: 3,
  primerError: null,
};

const DECISIONES_M2: DecisionScore[] = [
  {
    id: 201,
    solicitudId: 101,
    documento: "8942102",
    score: 762,
    banda: "A",
    shap: [
      { variable: "Pago servicios públicos (luz/agua)", valor: "98% puntual", aporte: 64 },
      { variable: "Actividad billetera digital", valor: "42 mov/mes", aporte: 48 },
      { variable: "Antigüedad telefonía móvil", valor: "36 meses", aporte: 31 },
      { variable: "Historial e-commerce", valor: "18 compras", aporte: 22 },
      { variable: "Devoluciones e-commerce", valor: "2 casos", aporte: -14 },
    ],
    entradas: { pagoServiciosPct: 98, transaccionesBilletera: 42, antiguedadTelefoniaMeses: 36 },
    modeloVersion: "v1.0",
    fuenteBuro: "CACHE",
    duracionMs: 1120,
    fecha: ahora(44),
  },
  {
    id: 202,
    solicitudId: 102,
    documento: "6723901",
    score: 710,
    banda: "B",
    shap: [
      { variable: "Pago servicios públicos (luz/agua)", valor: "91% puntual", aporte: 45 },
      { variable: "Actividad billetera digital", valor: "26 mov/mes", aporte: 32 },
      { variable: "Buró de crédito (fallback)", valor: "Sin buró", aporte: -40 },
      { variable: "Bono educación financiera", valor: "2 cursos", aporte: 20 },
    ],
    entradas: { pagoServiciosPct: 91, transaccionesBilletera: 26, bonoEducacion: 20 },
    modeloVersion: "v1.0",
    fuenteBuro: "SIN_BURO",
    duracionMs: 3180,
    fecha: ahora(27),
  },
];

const MODELOS_M2: ModeloScoring[] = [
  {
    id: 1,
    version: "v1.0",
    ranura: "AZUL",
    activo: true,
    pesos: { pagoServicios: 0.32, billetera: 0.25, telefonia: 0.18, ecommerce: 0.15, buro: 0.1 },
    intercepto: 520,
    umbral: 650,
    creadoEn: ahora(300),
    activadoEn: ahora(290),
  },
  {
    id: 2,
    version: "v1.1",
    ranura: "VERDE",
    activo: false,
    pesos: { pagoServicios: 0.35, billetera: 0.28, telefonia: 0.15, ecommerce: 0.14, buro: 0.08 },
    intercepto: 530,
    umbral: 650,
    creadoEn: ahora(60),
    activadoEn: null,
  },
];

const BURO_ESTADO_M2: EstadoCircuitBreakerBuro = {
  estado: "CERRADO",
  fallos: 0,
  proximoIntento: null,
  cacheHits: 19,
  llamadasPorSegundo: 3,
};

const DESEMBOLSOS_M3: Desembolso[] = [
  {
    id: 301,
    creditoId: 103,
    beneficiario: "Lucía Fernanda Rojas",
    monto: 300,
    canal: "BILLETERA",
    destino: "aes256:7012...41a",
    estado: "COMPLETADO",
    referenciaProveedor: "TIGOM-998412",
    creadoEn: ahora(118),
    completadoEn: ahora(117),
    intentos: [
      { id: 1, desembolsoId: 301, canal: "BILLETERA", resultado: "OK", detalle: "Acreditado", duracionMs: 420, fecha: ahora(117) },
    ],
  },
  {
    id: 302,
    creditoId: 101,
    beneficiario: "María Elena Quispe",
    monto: 420,
    canal: "CORRESPONSAL",
    destino: "aes256:9201...7b3",
    estado: "COMPLETADO",
    codigoRetiro: "48291044",
    referenciaProveedor: "CORR-LPZ-201",
    creadoEn: ahora(42),
    completadoEn: ahora(41),
    intentos: [
      { id: 2, desembolsoId: 302, canal: "BILLETERA", resultado: "ERROR", detalle: "Timeout proveedor", duracionMs: 3010, fecha: ahora(42) },
      { id: 3, desembolsoId: 302, canal: "CORRESPONSAL", resultado: "OK", detalle: "Código generado 72h", duracionMs: 510, fecha: ahora(41) },
    ],
  },
];

const CANALES_M3: CanalConfig[] = [
  { canal: "BILLETERA", habilitado: true, tasaFalloPct: 5, latenciaMs: 450, comision: 0.5 },
  { canal: "CUENTA", habilitado: true, tasaFalloPct: 2, latenciaMs: 820, comision: 1.0 },
  { canal: "CORRESPONSAL", habilitado: true, tasaFalloPct: 1, latenciaMs: 540, comision: 1.25 },
];

const PLANES_M4: PlanPago[] = [
  {
    id: 401,
    creditoId: 103,
    cliente: "Lucía Fernanda Rojas",
    monto: 300,
    tasa: 23,
    plazoMeses: 4,
    estado: "VIGENTE",
    segmento: "B",
    cuotas: [
      { id: 1, planId: 401, numero: 1, vence: ahora(-14400), capital: 72.1, interes: 5.75, total: 77.85, pagado: 77.85, estado: "PAGADA", diasMora: 0 },
      { id: 2, planId: 401, numero: 2, vence: ahora(-28800), capital: 73.5, interes: 4.35, total: 77.85, pagado: 0, estado: "PENDIENTE", diasMora: 0 },
    ],
    gestiones: [
      { id: 1, planId: 401, canal: "WHATSAPP", mensaje: "Recordatorio preventivo 3 días antes", resultado: "ENTREGADO", fecha: ahora(180) },
    ],
    acuerdos: [],
  },
  {
    id: 402,
    creditoId: 98,
    cliente: "Roberto Carlos Mendoza",
    monto: 650,
    tasa: 28,
    plazoMeses: 6,
    estado: "EN_MORA",
    segmento: "C",
    cuotas: [
      { id: 3, planId: 402, numero: 1, vence: ahora(21600), capital: 102.4, interes: 15.1, total: 117.5, pagado: 0, estado: "VENCIDA", diasMora: 15 },
    ],
    gestiones: [
      { id: 2, planId: 402, canal: "SMS", mensaje: "Cuota vencida: evita recargos por mora", resultado: "ENTREGADO", fecha: ahora(1440) },
      { id: 3, planId: 402, canal: "EMAIL", mensaje: "Propuesta de acuerdo de pago disponible", resultado: "ABIERTO", fecha: ahora(360) },
    ],
    acuerdos: [],
  },
];

const FONDOS_M5: Fondo[] = [
  {
    id: 501,
    nombre: "Fondo Andino Inclusión I",
    capitalComprometido: 250_000,
    capitalColocado: 168_400,
    limiteExposicionPct: { A: 45, B: 35, C: 15, D: 5 },
    activo: true,
  },
  {
    id: 502,
    nombre: "Pacífico Impacto Latam",
    capitalComprometido: 180_000,
    capitalColocado: 121_900,
    limiteExposicionPct: { A: 50, B: 30, C: 15, D: 5 },
    activo: true,
  },
];

const POSICIONES_M5: PosicionCredito[] = [
  { creditoId: 101, fondoId: 501, monto: 420, tasa: 18, plazoMeses: 6, banda: "A", estado: "DESEMBOLSADO", saldo: 420, pagado: 0, diasMora: 0, fechaDesembolso: ahora(41) },
  { creditoId: 103, fondoId: 501, monto: 300, tasa: 23, plazoMeses: 4, banda: "B", estado: "DESEMBOLSADO", saldo: 222.15, pagado: 77.85, diasMora: 0, fechaDesembolso: ahora(117) },
  { creditoId: 98, fondoId: 501, monto: 650, tasa: 28, plazoMeses: 6, banda: "C", estado: "EN_MORA", saldo: 650, pagado: 0, diasMora: 15, fechaDesembolso: ahora(43200) },
];

const METRICAS_M5: MetricaSnapshot = {
  id: 1,
  fondoId: 501,
  tir: 19.4,
  moraPct: 8.6,
  flujoProyectado: [
    { mes: "Mes 1", monto: 18_400 },
    { mes: "Mes 2", monto: 21_200 },
    { mes: "Mes 3", monto: 22_950 },
    { mes: "Mes 4", monto: 19_800 },
    { mes: "Mes 5", monto: 17_600 },
    { mes: "Mes 6", monto: 16_100 },
  ],
  exposicion: [
    { nombre: "A", cantidad: 44 },
    { nombre: "B", cantidad: 34 },
    { nombre: "C", cantidad: 17 },
    { nombre: "D", cantidad: 5 },
  ],
  fecha: ahora(1),
};

const VERIFICACIONES_M6: VerificacionFraude[] = [
  {
    id: 601,
    solicitudId: 101,
    documentoHash: "sha256:9f86d081...a08",
    similitudMax: 0.12,
    coincidencias: [],
    reglasActivadas: [],
    riesgo: "BAJO",
    duracionMs: 410,
    fecha: ahora(44),
  },
  {
    id: 602,
    solicitudId: 104,
    documentoHash: "sha256:1a04e219...8b3",
    similitudMax: 0.94,
    coincidencias: [{ identidadRobadaId: 7, fuente: "SEGIP_ALERTA" }],
    reglasActivadas: ["SIMILITUD_BIOMETRICA_>=_0.90", "VELOCIDAD_3_EN_10_MIN"],
    riesgo: "ALTO",
    duracionMs: 530,
    fecha: ahora(74),
  },
];

const CURSOS_M6: CursoEducacion[] = [
  { id: 1, titulo: "Presupuesto personal y flujo mensual", modulos: 4, puntos: 120, bonoScore: 10, bonoTasaPct: 0.5, activo: true },
  { id: 2, titulo: "Uso responsable del crédito digital", modulos: 5, puntos: 180, bonoScore: 15, bonoTasaPct: 1.0, activo: true },
  { id: 3, titulo: "Ahorro de emergencia e historial financiero", modulos: 4, puntos: 150, bonoScore: 10, bonoTasaPct: 0.75, activo: true },
];

const PROGRESO_M6: ProgresoCurso[] = [
  { id: 1, documento: "8942102", cursoId: 1, avancePct: 100, completadoEn: ahora(1440), puntos: 120 },
  { id: 2, documento: "8942102", cursoId: 2, avancePct: 60, completadoEn: null, puntos: 108 },
];

const PERFIL_M6: PerfilGamificado = {
  documento: "8942102",
  puntosTotales: 228,
  nivel: "PLATA",
  insignias: ["Primer curso", "Pagador puntual"],
};

const STATS_M1: StatsM1 = {
  servicio: "Servicio de Créditos",
  modulo: "modulo1",
  total: 15,
  activos: 14,
  porEstado: [
    { nombre: "APROBADA_AUTOMATICA", cantidad: 6 },
    { nombre: "REVISION_MANUAL", cantidad: 4 },
    { nombre: "DESEMBOLSADA", cantidad: 3 },
    { nombre: "RECHAZADA", cantidad: 2 },
  ],
  montoTotal: 12_450,
  eventosRecibidos: 18,
  ultimaActualizacion: ahora(0),
  aprobacionAutomaticaPct: 60,
  tiempoMedioDecisionMs: 1450,
  enRevision: 4,
  montoAprobado: 9_800,
};

const STATS_M2: StatsM2 = {
  servicio: "Motor de Scoring",
  modulo: "modulo2",
  total: 20,
  activos: 20,
  porEstado: [
    { nombre: "A", cantidad: 6 },
    { nombre: "B", cantidad: 8 },
    { nombre: "C", cantidad: 4 },
    { nombre: "D", cantidad: 2 },
  ],
  montoTotal: 0,
  eventosRecibidos: 15,
  ultimaActualizacion: ahora(0),
  scorePromedio: 702,
  porBanda: [
    { nombre: "A", cantidad: 6 },
    { nombre: "B", cantidad: 8 },
    { nombre: "C", cantidad: 4 },
    { nombre: "D", cantidad: 2 },
  ],
  modeloActivo: "v1.0",
  estadoBuro: "CERRADO",
  cacheHitPct: 42.5,
  duracionMediaMs: 1280,
};

const STATS_M3: StatsM3 = {
  servicio: "Servicio de Desembolsos",
  modulo: "modulo3",
  total: 12,
  activos: 12,
  porEstado: [
    { nombre: "COMPLETADO", cantidad: 10 },
    { nombre: "FALLIDO", cantidad: 1 },
    { nombre: "EN_PROCESO", cantidad: 1 },
  ],
  montoTotal: 8_950,
  eventosRecibidos: 12,
  ultimaActualizacion: ahora(0),
  porCanal: [
    { nombre: "BILLETERA", cantidad: 6 },
    { nombre: "CUENTA", cantidad: 4 },
    { nombre: "CORRESPONSAL", cantidad: 2 },
  ],
  montoDesembolsado: 8_450,
  tasaExitoPct: 83.3,
  tiempoMedioMs: 620,
};

const STATS_M4: StatsM4 = {
  servicio: "Servicio de Cobranza",
  modulo: "modulo4",
  total: 12,
  activos: 11,
  porEstado: [
    { nombre: "VIGENTE", cantidad: 6 },
    { nombre: "EN_MORA", cantidad: 4 },
    { nombre: "REESTRUCTURADO", cantidad: 1 },
    { nombre: "CANCELADO", cantidad: 1 },
  ],
  montoTotal: 9_400,
  eventosRecibidos: 10,
  ultimaActualizacion: ahora(0),
  moraPct: 14.2,
  montoVencido: 1_335,
  recuperadoMes: 2_840,
  gestionesPorCanal: [
    { nombre: "WHATSAPP", cantidad: 18 },
    { nombre: "SMS", cantidad: 11 },
    { nombre: "EMAIL", cantidad: 7 },
  ],
};

const STATS_M5: StatsM5 = {
  servicio: "Portal de Inversionistas",
  modulo: "modulo5",
  total: 30,
  activos: 28,
  porEstado: [
    { nombre: "DESEMBOLSADO", cantidad: 20 },
    { nombre: "EN_MORA", cantidad: 5 },
    { nombre: "CANCELADO", cantidad: 3 },
    { nombre: "APROBADO", cantidad: 2 },
  ],
  montoTotal: 42_500,
  eventosRecibidos: 25,
  ultimaActualizacion: ahora(0),
  tirPromedio: 19.4,
  moraPct: 9.8,
  capitalColocado: 42_500,
  exposicionPorBanda: [
    { nombre: "A", cantidad: 12 },
    { nombre: "B", cantidad: 10 },
    { nombre: "C", cantidad: 6 },
    { nombre: "D", cantidad: 2 },
  ],
  fondos: 5,
};

const STATS_M6: StatsM6 = {
  servicio: "Identidad, Fraude y Educación",
  modulo: "modulo6",
  total: 24,
  activos: 24,
  porEstado: [
    { nombre: "BAJO", cantidad: 18 },
    { nombre: "MEDIO", cantidad: 4 },
    { nombre: "ALTO", cantidad: 2 },
  ],
  montoTotal: 2,
  eventosRecibidos: 20,
  ultimaActualizacion: ahora(0),
  fraudesDetectados: 2,
  tasaFraudePct: 8.3,
  cursosCompletados: 14,
  usuariosActivos: 10,
  porNivel: [
    { nombre: "BRONCE", cantidad: 4 },
    { nombre: "PLATA", cantidad: 4 },
    { nombre: "ORO", cantidad: 2 },
  ],
};

/** Mocks completos de dominio NeoLend listos para `useApi` en cada pantalla. */
export const MOCKS_NEOLEND = {
  m1: {
    solicitudes: SOLICITUDES_M1,
    eventosCredito: EVENTOS_CREDITO_M1,
    verificacionAuditoria: VERIFICACION_AUDITORIA_M1,
    stats: STATS_M1,
  },
  m2: {
    decisiones: DECISIONES_M2,
    modelos: MODELOS_M2,
    buroEstado: BURO_ESTADO_M2,
    stats: STATS_M2,
  },
  m3: {
    desembolsos: DESEMBOLSOS_M3,
    canales: CANALES_M3,
    stats: STATS_M3,
  },
  m4: {
    planes: PLANES_M4,
    stats: STATS_M4,
  },
  m5: {
    fondos: FONDOS_M5,
    posiciones: POSICIONES_M5,
    metricas: METRICAS_M5,
    stats: STATS_M5,
  },
  m6: {
    verificaciones: VERIFICACIONES_M6,
    cursos: CURSOS_M6,
    progreso: PROGRESO_M6,
    perfil: PERFIL_M6,
    stats: STATS_M6,
  },
};

// ============================================================================
// Compatibilidad con la plantilla base (modulo-base.tsx y page.tsx inicial)
// ============================================================================

const ESTADOS: EstadoRegistro[] = ["PENDIENTE", "EN_PROCESO", "COMPLETADO", "COMPLETADO", "RECHAZADO"];
const NOMBRES = [
  "Solicitud María Quispe",
  "Solicitud Carlos Mamani",
  "Desembolso Lucía Rojas",
  "Gestión Cobranza #402",
  "Evaluación Scoring #201",
  "Alerta Biométrica #602",
];

function registros(n: number): Registro[] {
  return NOMBRES.map((nombre, i) => ({
    id: i + 1,
    codigo: `NL${n}-${String(i + 1).padStart(4, "0")}`,
    nombre,
    estado: ESTADOS[(i + n) % ESTADOS.length],
    monto: Math.round((250 + i * 115 + n * 45) * 100) / 100,
    activo: true,
    creadoEn: ahora((i + 1) * 30),
    actualizadoEn: ahora(i * 15),
  }));
}

function eventos(n: number): EventoRecibido[] {
  const mapa: Record<number, { origen: string; tipo: string }> = {
    1: { origen: "modulo2", tipo: "scoring.score.calculado" },
    2: { origen: "modulo1", tipo: "creditos.solicitud.recibida" },
    3: { origen: "modulo1", tipo: "creditos.credito.aprobado" },
    4: { origen: "modulo3", tipo: "desembolsos.desembolso.completado" },
    5: { origen: "modulo4", tipo: "cobranza.pago.registrado" },
    6: { origen: "modulo1", tipo: "creditos.solicitud.recibida" },
  };
  const cfg = mapa[n];
  return [1, 2, 3].map((i) => ({
    id: `mock-${n}-${i}`,
    tipo: cfg.tipo,
    origen: cfg.origen,
    datos: { solicitudId: 100 + i, monto: 300 + i * 80 },
    canal: i === 3 ? "http" : "kafka",
    fecha: ahora(i * 10),
  }));
}

export const MOCKS: Record<ModKey, { registros: Registro[]; stats: StatsM1 & StatsM2 & StatsM3 & StatsM4 & StatsM5 & StatsM6; eventos: EventoRecibido[] }> = {
  m1: { registros: registros(1), stats: STATS_M1, eventos: eventos(1) },
  m2: { registros: registros(2), stats: STATS_M2, eventos: eventos(2) },
  m3: { registros: registros(3), stats: STATS_M3, eventos: eventos(3) },
  m4: { registros: registros(4), stats: STATS_M4, eventos: eventos(4) },
  m5: { registros: registros(5), stats: STATS_M5, eventos: eventos(5) },
  m6: { registros: registros(6), stats: STATS_M6, eventos: eventos(6) },
};
