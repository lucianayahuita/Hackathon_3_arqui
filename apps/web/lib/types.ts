/**
 * Tipos de TODOS los servicios de NeoLend Financial Corp.
 * Alineados a contracts/modulo1..6.md y al plan oficial en main.
 * Dueño: Axl.
 */

// ============================================================================
// Tipos base de compatibilidad (esqueleto / plantilla / smoke)
// ============================================================================

export type EstadoRegistro = "PENDIENTE" | "EN_PROCESO" | "COMPLETADO" | "RECHAZADO";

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

/** Shape EXACTO de GET /stats en todos los servicios (ver contracts/moduloX.md). */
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

export type RolHeader =
  | "SOLICITANTE"
  | "ANALISTA"
  | "COBRANZA"
  | "INVERSIONISTA"
  | "SUPERINTENDENCIA"
  | "COMERCIO"
  | "ADMIN";

export type BandaScore = "A" | "B" | "C" | "D";

// ============================================================================
// M1 · Servicio de Créditos (CQRS + Event Sourcing + Auditoría Ed25519)
// ============================================================================

export type EstadoSolicitud =
  | "RECIBIDA"
  | "EN_EVALUACION"
  | "APROBADA_AUTOMATICA"
  | "REVISION_MANUAL"
  | "APROBADA_MANUAL"
  | "RECHAZADA"
  | "DESEMBOLSADA"
  | "EN_COBRANZA";

export type SolicitudVista = {
  id: number | string;
  clienteDoc: string;
  clienteNombre: string;
  canal: "APP" | "COMERCIO";
  comercioId?: string | null;
  monto: number;
  plazoMeses: number;
  estado: EstadoSolicitud;
  score?: number | null;
  banda?: BandaScore | null;
  riesgoFraude?: "BAJO" | "MEDIO" | "ALTO" | null;
  motivo?: string | null;
  tasa: number;
  creadoEn: string;
  decididoEn?: string | null;
  tiempoDecisionMs?: number | null;
};

export type CrearSolicitud = {
  documento: string;
  clienteNombre: string;
  monto: number;
  plazoMeses: number;
  canal?: "APP" | "COMERCIO";
  comercioId?: string;
  canalPreferido?: CanalDesembolso;
};

export type EventoCredito = {
  id: number;
  streamId: string | number;
  version: number;
  tipo: string;
  datos: Record<string, unknown>;
  actor: { usuario: string; rol: string };
  fecha: string;
  hashPrevio?: string | null;
  hash?: string | null;
  firma?: string | null;
};

export type VerificacionAuditoria = {
  valido: boolean;
  eventos: number;
  primerError?: { id: number; streamId: string | number; motivo: string } | null;
};

// ============================================================================
// M2 · Motor de Scoring (SHAP + Circuit Breaker + Blue/Green)
// ============================================================================

export type EstadoBuro = "CERRADO" | "ABIERTO" | "SEMIABIERTO";
export type FuenteBuro = "EN_VIVO" | "CACHE" | "SIN_BURO";

export type ShapItem = {
  variable: string;
  valor: number | string;
  aporte: number;
};

export type ModeloScoring = {
  id: number;
  version: string;
  ranura: "AZUL" | "VERDE";
  activo: boolean;
  pesos: Record<string, number>;
  intercepto: number;
  umbral: number;
  creadoEn: string;
  activadoEn?: string | null;
};

export type DecisionScore = {
  id: number;
  solicitudId: string | number;
  documento: string;
  score: number;
  banda: BandaScore;
  shap: ShapItem[];
  entradas: Record<string, unknown>;
  modeloVersion: string;
  fuenteBuro: FuenteBuro;
  duracionMs: number;
  fecha: string;
};

export type EstadoCircuitBreakerBuro = {
  estado: EstadoBuro;
  fallos: number;
  proximoIntento?: string | null;
  cacheHits: number;
  llamadasPorSegundo: number;
};

// ============================================================================
// M3 · Servicio de Desembolsos
// ============================================================================

export type CanalDesembolso = "BILLETERA" | "CUENTA" | "CORRESPONSAL";
export type EstadoDesembolso = "PENDIENTE" | "EN_PROCESO" | "COMPLETADO" | "FALLIDO";

export type IntentoDesembolso = {
  id: number;
  desembolsoId: number;
  canal: CanalDesembolso;
  resultado: "OK" | "ERROR";
  detalle: string;
  duracionMs: number;
  fecha: string;
};

export type Desembolso = {
  id: number;
  creditoId: string | number;
  beneficiario: string;
  monto: number;
  canal: CanalDesembolso;
  destino: string;
  estado: EstadoDesembolso;
  codigoRetiro?: string | null;
  referenciaProveedor?: string | null;
  creadoEn: string;
  completadoEn?: string | null;
  intentos?: IntentoDesembolso[];
};

export type CanalConfig = {
  canal: CanalDesembolso;
  habilitado: boolean;
  tasaFalloPct: number;
  latenciaMs: number;
  comision: number;
};

// ============================================================================
// M4 · Servicio de Cobranza
// ============================================================================

export type EstadoPlanPago = "VIGENTE" | "EN_MORA" | "REESTRUCTURADO" | "CANCELADO";
export type CanalGestion = "WHATSAPP" | "SMS" | "EMAIL";

export type Cuota = {
  id: number;
  planId: number;
  numero: number;
  vence: string;
  capital: number;
  interes: number;
  total: number;
  pagado: number;
  estado: "PENDIENTE" | "PAGADA" | "VENCIDA";
  diasMora: number;
};

export type GestionCobranza = {
  id: number;
  planId: number;
  canal: CanalGestion;
  mensaje: string;
  resultado: string;
  fecha: string;
};

export type AcuerdoCobranza = {
  id: number;
  planId: number;
  tipo: "ACUERDO_PAGO" | "REESTRUCTURACION";
  detalle: Record<string, unknown>;
  estado: string;
  creadoPor: string;
  fecha: string;
};

export type PlanPago = {
  id: number;
  creditoId: string | number;
  cliente: string;
  monto: number;
  tasa: number;
  plazoMeses: number;
  estado: EstadoPlanPago;
  segmento: BandaScore;
  cuotas?: Cuota[];
  gestiones?: GestionCobranza[];
  acuerdos?: AcuerdoCobranza[];
};

// ============================================================================
// M5 · Portal de Inversionistas (Read Model CQRS)
// ============================================================================

export type Fondo = {
  id: number;
  nombre: string;
  capitalComprometido: number;
  capitalColocado: number;
  limiteExposicionPct: Record<string, number>;
  activo: boolean;
};

export type PosicionCredito = {
  creditoId: string | number;
  fondoId: number;
  monto: number;
  tasa: number;
  plazoMeses: number;
  banda: BandaScore;
  estado: "APROBADO" | "DESEMBOLSADO" | "EN_MORA" | "CANCELADO";
  saldo: number;
  pagado: number;
  diasMora: number;
  fechaDesembolso?: string | null;
};

export type MetricaSnapshot = {
  id: number;
  fondoId: number;
  tir: number;
  moraPct: number;
  flujoProyectado: { mes: string; monto: number }[];
  exposicion: ConteoPorNombre[];
  fecha: string;
};

// ============================================================================
// M6 · Identidad, Fraude y Educación (Data Residency Local)
// ============================================================================

export type NivelRiesgoFraude = "BAJO" | "MEDIO" | "ALTO";
export type NivelGamificacion = "BRONCE" | "PLATA" | "ORO";

export type VerificacionFraude = {
  id: number;
  solicitudId: string | number;
  documentoHash: string;
  similitudMax: number;
  coincidencias: unknown[];
  reglasActivadas: string[];
  riesgo: NivelRiesgoFraude;
  duracionMs: number;
  fecha: string;
};

export type CursoEducacion = {
  id: number;
  titulo: string;
  modulos: number;
  puntos: number;
  bonoScore: number;
  bonoTasaPct: number;
  activo: boolean;
};

export type ProgresoCurso = {
  id: number;
  documento: string;
  cursoId: number;
  avancePct: number;
  completadoEn?: string | null;
  puntos: number;
};

export type PerfilGamificado = {
  documento: string;
  puntosTotales: number;
  nivel: NivelGamificacion;
  insignias: string[];
};

// ============================================================================
// Stats extendidos por servicio (compatibles con StatsBase)
// ============================================================================

export type StatsM1 = StatsBase & {
  aprobacionAutomaticaPct?: number;
  tiempoMedioDecisionMs?: number;
  enRevision?: number;
  montoAprobado?: number;
};

export type StatsM2 = StatsBase & {
  scorePromedio?: number;
  porBanda?: ConteoPorNombre[];
  modeloActivo?: string;
  estadoBuro?: EstadoBuro;
  cacheHitPct?: number;
  duracionMediaMs?: number;
};

export type StatsM3 = StatsBase & {
  porCanal?: ConteoPorNombre[];
  montoDesembolsado?: number;
  tasaExitoPct?: number;
  tiempoMedioMs?: number;
};

export type StatsM4 = StatsBase & {
  moraPct?: number;
  montoVencido?: number;
  recuperadoMes?: number;
  gestionesPorCanal?: ConteoPorNombre[];
};

export type StatsM5 = StatsBase & {
  tirPromedio?: number;
  moraPct?: number;
  capitalColocado?: number;
  exposicionPorBanda?: ConteoPorNombre[];
  fondos?: number;
};

export type StatsM6 = StatsBase & {
  fraudesDetectados?: number;
  tasaFraudePct?: number;
  cursosCompletados?: number;
  usuariosActivos?: number;
  porNivel?: ConteoPorNombre[];
};
