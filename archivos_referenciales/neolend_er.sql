-- NeoLend (PostgreSQL). Cada bloque es la BD de un microservicio.
-- Las referencias entre servicios son logicas (sin FK).
-- evento_credito y registro_decision: solo INSERT.

-- ===== BD identidad =====
CREATE TABLE usuario (
  id bigserial PRIMARY KEY,
  email varchar(150) NOT NULL UNIQUE,
  password_hash varchar(150) NOT NULL,
  estado varchar(150) NOT NULL
);
CREATE TABLE rol (
  id bigserial PRIMARY KEY,
  nombre varchar(150) NOT NULL UNIQUE
);
CREATE TABLE usuario_rol (
  id bigserial PRIMARY KEY,
  usuario_id bigint NOT NULL REFERENCES usuario(id),
  rol_id bigint NOT NULL REFERENCES rol(id),
  UNIQUE (usuario_id, rol_id)
);
CREATE TABLE solicitante (
  id bigserial PRIMARY KEY,
  usuario_id bigint NOT NULL,
  ci_cifrado text NOT NULL,
  ci_hash varchar(150) NOT NULL UNIQUE,
  nombre varchar(150) NOT NULL,
  fecha_nac date NOT NULL,
  telefono varchar(150) NOT NULL
);
CREATE TABLE comercio (
  id bigserial PRIMARY KEY,
  usuario_id bigint NOT NULL,
  nit varchar(150) NOT NULL UNIQUE,
  razon_social varchar(150) NOT NULL,
  estado varchar(150) NOT NULL
);
INSERT INTO rol (nombre) VALUES ('SOLICITANTE'), ('ANALISTA_RIESGO'), ('GESTOR_COBRANZA'), ('INVERSIONISTA'), ('REGULADOR'), ('COMERCIO'), ('ADMINISTRADOR'); -- ADMINISTRADOR es opcional

-- ===== BD creditos =====
CREATE TABLE solicitud (
  id bigserial PRIMARY KEY,
  solicitante_id bigint NOT NULL,
  comercio_id bigint,
  monto decimal(14,4) NOT NULL,
  plazo_meses int NOT NULL,
  estado varchar(150) NOT NULL,
  creada_en timestamp NOT NULL
);
CREATE TABLE evento_credito (
  id bigserial PRIMARY KEY,
  aggregate_id bigint NOT NULL,
  version int NOT NULL,
  tipo varchar(150) NOT NULL,
  payload text NOT NULL,
  hash varchar(150) NOT NULL,
  creado_en timestamp NOT NULL,
  UNIQUE (aggregate_id, version)
);
CREATE TABLE credito (
  id bigserial PRIMARY KEY,
  solicitud_id bigint NOT NULL REFERENCES solicitud(id),
  monto decimal(14,4) NOT NULL,
  tasa decimal(14,4) NOT NULL,
  saldo decimal(14,4) NOT NULL,
  estado varchar(150) NOT NULL
);
CREATE TABLE cuota (
  id bigserial PRIMARY KEY,
  credito_id bigint NOT NULL REFERENCES credito(id),
  numero int NOT NULL,
  monto decimal(14,4) NOT NULL,
  vence_en date NOT NULL,
  estado varchar(150) NOT NULL
);

-- ===== BD scoring =====
CREATE TABLE modelo_version (
  id bigserial PRIMARY KEY,
  version varchar(150) NOT NULL UNIQUE,
  color varchar(150) NOT NULL,
  estado varchar(150) NOT NULL,
  pesos text NOT NULL
);
CREATE TABLE evaluacion (
  id bigserial PRIMARY KEY,
  solicitud_id bigint NOT NULL,
  modelo_version_id bigint NOT NULL REFERENCES modelo_version(id),
  score decimal(14,4) NOT NULL,
  decision varchar(150) NOT NULL,
  duracion_ms int NOT NULL,
  creada_en timestamp NOT NULL
);
CREATE TABLE variable_evaluacion (
  id bigserial PRIMARY KEY,
  evaluacion_id bigint NOT NULL REFERENCES evaluacion(id),
  fuente varchar(150) NOT NULL,
  nombre varchar(150) NOT NULL,
  valor varchar(150) NOT NULL,
  shap_value decimal(14,4) NOT NULL
);
CREATE TABLE consulta_buro_cache (
  id bigserial PRIMARY KEY,
  ci_hash varchar(150) NOT NULL UNIQUE,
  respuesta text NOT NULL,
  expira_en timestamp NOT NULL
);
CREATE TABLE revision_manual (
  id bigserial PRIMARY KEY,
  evaluacion_id bigint NOT NULL REFERENCES evaluacion(id),
  analista_id bigint NOT NULL,
  decision varchar(150) NOT NULL,
  justificacion text NOT NULL,
  fecha timestamp NOT NULL
);
CREATE TABLE auditoria_sesgo (
  id bigserial PRIMARY KEY,
  modelo_version_id bigint NOT NULL REFERENCES modelo_version(id),
  periodo varchar(150) NOT NULL,
  segmento varchar(150) NOT NULL,
  tasa_aprobacion decimal(14,4) NOT NULL
);

-- ===== BD fraude =====
CREATE TABLE verificacion (
  id bigserial PRIMARY KEY,
  solicitud_id bigint NOT NULL,
  hash_biometrico varchar(150) NOT NULL,
  resultado varchar(150) NOT NULL,
  nivel_riesgo varchar(150) NOT NULL
);
CREATE TABLE identidad_robada (
  id bigserial PRIMARY KEY,
  ci_hash varchar(150) NOT NULL UNIQUE,
  fuente varchar(150) NOT NULL
);
CREATE TABLE alerta_fraude (
  id bigserial PRIMARY KEY,
  verificacion_id bigint NOT NULL REFERENCES verificacion(id),
  motivo varchar(150) NOT NULL,
  estado varchar(150) NOT NULL
);

-- ===== BD desembolso =====
CREATE TABLE desembolso (
  id bigserial PRIMARY KEY,
  credito_id bigint NOT NULL,
  canal varchar(150) NOT NULL,
  monto decimal(14,4) NOT NULL,
  estado varchar(150) NOT NULL,
  referencia_externa varchar(100),
  idempotency_key varchar(150) NOT NULL UNIQUE
);

-- ===== BD cobranza =====
CREATE TABLE caso_cobranza (
  id bigserial PRIMARY KEY,
  credito_id bigint NOT NULL,
  gestor_id bigint NOT NULL,
  dias_mora int NOT NULL,
  estado varchar(150) NOT NULL
);
CREATE TABLE recordatorio (
  id bigserial PRIMARY KEY,
  caso_id bigint NOT NULL REFERENCES caso_cobranza(id),
  canal varchar(150) NOT NULL,
  estado varchar(150) NOT NULL,
  enviado_en timestamp NOT NULL
);
CREATE TABLE pago (
  id bigserial PRIMARY KEY,
  credito_id bigint NOT NULL,
  cuota_id bigint,
  monto decimal(14,4) NOT NULL,
  fecha timestamp NOT NULL
);
CREATE TABLE acuerdo_pago (
  id bigserial PRIMARY KEY,
  caso_id bigint NOT NULL REFERENCES caso_cobranza(id),
  monto decimal(14,4) NOT NULL,
  fecha_limite date NOT NULL,
  estado varchar(150) NOT NULL
);
CREATE TABLE reestructuracion (
  id bigserial PRIMARY KEY,
  caso_id bigint NOT NULL REFERENCES caso_cobranza(id),
  nuevo_plazo int NOT NULL,
  nueva_tasa decimal(14,4) NOT NULL,
  fecha timestamp NOT NULL
);
CREATE TABLE reporte_buro (
  id bigserial PRIMARY KEY,
  caso_id bigint NOT NULL REFERENCES caso_cobranza(id),
  estado varchar(150) NOT NULL,
  enviado_en timestamp NOT NULL
);

-- ===== BD inversionistas =====
CREATE TABLE fondo (
  id bigserial PRIMARY KEY,
  usuario_id bigint NOT NULL,
  nombre varchar(150) NOT NULL
);
CREATE TABLE inversion (
  id bigserial PRIMARY KEY,
  fondo_id bigint NOT NULL REFERENCES fondo(id),
  credito_id bigint NOT NULL,
  monto decimal(14,4) NOT NULL
);
CREATE TABLE metrica_cartera (
  id bigserial PRIMARY KEY,
  fecha date NOT NULL,
  segmento varchar(150) NOT NULL,
  tir decimal(14,4) NOT NULL,
  morosidad decimal(14,4) NOT NULL,
  flujo_proyectado decimal(14,4) NOT NULL,
  exposicion decimal(14,4) NOT NULL
);

-- ===== BD educacion =====
CREATE TABLE curso (
  id bigserial PRIMARY KEY,
  titulo varchar(150) NOT NULL,
  puntos_score int NOT NULL,
  descuento_tasa decimal(14,4) NOT NULL
);
CREATE TABLE progreso_curso (
  id bigserial PRIMARY KEY,
  solicitante_id bigint NOT NULL,
  curso_id bigint NOT NULL REFERENCES curso(id),
  porcentaje int NOT NULL
);
CREATE TABLE bonificacion (
  id bigserial PRIMARY KEY,
  solicitante_id bigint NOT NULL,
  curso_id bigint NOT NULL REFERENCES curso(id),
  puntos_score int NOT NULL,
  descuento_tasa decimal(14,4) NOT NULL
);

-- ===== BD auditoria =====
CREATE TABLE registro_decision (
  id bigserial PRIMARY KEY,
  evaluacion_id bigint NOT NULL,
  snapshot_variables text NOT NULL,
  pesos text NOT NULL,
  decision varchar(150) NOT NULL,
  hash_anterior varchar(100),
  hash varchar(150) NOT NULL,
  firma_digital text NOT NULL,
  fecha timestamp NOT NULL
);
CREATE TABLE reporte_regulatorio (
  id bigserial PRIMARY KEY,
  periodo varchar(150) NOT NULL,
  archivo varchar(150) NOT NULL,
  firma text NOT NULL
);
