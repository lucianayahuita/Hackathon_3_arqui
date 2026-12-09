# Diagramas (Mermaid) — NeoLend Financial Corp.

> Exportables a PNG/SVG desde https://mermaid.live para pegar en `docs/Informe_3RA_Hackathon_NeoLend.docx`.
> Alineados al plan oficial en `main`. Dueño de diseño: **Axl** (con Jean y Laura).

## 1. C4 — Nivel 1: Contexto

```mermaid
flowchart LR
  SOL(["Solicitante"]) --> NL["NeoLend Financial Corp.<br/>Plataforma FinTech de Crédito Digital"]
  ANA(["Analista de Riesgo"]) --> NL
  GES(["Gestor de Cobranza"]) --> NL
  INV(["Inversionista"]) --> NL
  REG(["Superintendencia"]) --> NL
  COM(["Comercio Afiliado"]) --> NL
  ADM(["Administrador"]) --> NL
  NL -->|SOAP · 10 req/s| BURO["Buró de Crédito<br/>(IBM Z Mainframe · 8–15 s)"]
  NL -->|REST| ALT["Datos Alternativos<br/>(Servicios Públicos, Billeteras, E-commerce)"]
  NL -->|REST| PAGOS["Red de Desembolso<br/>(Billeteras, Bancos, Corresponsales)"]
  NL -->|Webhook| MSG["Notificaciones<br/>(WhatsApp, SMS, Email)"]
```

## 2. C4 — Nivel 2: Contenedores

```mermaid
flowchart LR
  U(["7 Roles (x-rol / x-usuario)"]) -->|HTTPS| WEB["apps/web · Next.js 15<br/>Panel de Analítica + API Gateway :3000"]
  WEB -->|/api/m1| M1["ms-modulo1 :3001<br/>Créditos (CQRS + ES + Firma Ed25519)"]
  WEB -->|/api/m2| M2["ms-modulo2 :3002<br/>Motor de Scoring (Blue/Green · SHAP · CB)"]
  WEB -->|/api/m3| M3["ms-modulo3 :3003<br/>Servicio de Desembolsos"]
  WEB -->|/api/m4| M4["ms-modulo4 :3004<br/>Servicio de Cobranza"]
  WEB -->|/api/m5| M5["ms-modulo5 :3005<br/>Portal de Inversionistas (Read Model)"]
  WEB -->|/api/m6| M6["ms-modulo6 :3006<br/>Identidad, Fraude Local y Educación"]

  M1 -- "creditos.*" --> K[("Redpanda / Kafka :9092")]
  M2 -- "scoring.*" --> K
  M3 -- "desembolsos.*" --> K
  M4 -- "cobranza.*" --> K
  M6 -- "fraude.* · educacion.*" --> K

  K -- "creditos.solicitud.recibida" --> M2 & M6
  K -- "creditos.credito.aprobado" --> M3 & M5
  K -- "scoring.* · fraude.* · educacion.*" --> M1
  K -- "desembolsos.*" --> M1 & M4 & M5
  K -- "cobranza.*" --> M1 & M5

  M1 --- D1[("db_modulo1")]
  M2 --- D2[("db_modulo2")]
  M3 --- D3[("db_modulo3")]
  M4 --- D4[("db_modulo4")]
  M5 --- D5[("db_modulo5")]
  M6 --- D6[("db_modulo6")]
```

## 3. C4 — Nivel 3: Componentes del Motor de Scoring (`ms-modulo2`)

```mermaid
flowchart TB
  EV["Consumidor Kafka / Plan B HTTP<br/>(creditos.solicitud.recibida)"] --> ORQ["Orquestador de Scoring<br/>(SLA < 60 s)"]
  ORQ --> CB["Adaptador Buró IBM Z<br/>Token Bucket 10 req/s · CacheBuro 24h · Timeout 3s · CircuitBreaker"]
  ORQ --> ALT["PerfilAlternativo<br/>(Luz/Agua/Tel, Billeteras, E-commerce, Recargas)"]
  CB --> MOD["ModeloScoring Activo<br/>(Ranura AZUL / VERDE sin downtime)"]
  ALT --> MOD
  MOD --> SHAP["Explicador SHAP<br/>(aporte = peso × (valor − media))"]
  SHAP --> DB[("db_modulo2")]
  SHAP --> PUB["Publica scoring.score.calculado<br/>(score, banda, shap[], entradas, modeloVersion → M1)"]
```

## 4. Pipeline de Scoring y Estrategia de Circuit Breaker (< 60 s)

```mermaid
flowchart TD
  A["creditos.solicitud.recibida (M1)"] --> B{"¿CacheBuro vigente (24h)?"}
  B -- "Sí (CACHE)" --> E["Datos Buró (< 50 ms)"]
  B -- "No" --> C{"¿CircuitBreaker = ABIERTO?"}
  C -- "Sí" --> F["SIN_BURO (−40 pts / escalable)"]
  C -- "No (CERRADO / SEMIABIERTO)" --> D["Token Bucket 10 req/s<br/>+ Buró SOAP (Timeout 3 s)"]
  D -- "OK (EN_VIVO)" --> E2["Guarda CacheBuro 24h"]
  D -- "3 fallos → ABIERTO 15s" --> F

  A --> G["PerfilAlternativo + BonoEducacion (+30 max)"]
  E --> H["ModeloScoring (AZUL/VERDE) + SHAP (300–850)"]
  E2 --> H
  G --> H
  F --> H

  H --> I["Publica scoring.score.calculado → M1"]
  I --> J{"Decisión en M1"}
  J -- "Fraude ALTO o Score < 650 (≤500)" --> R["RECHAZADA"]
  J -- "Monto ≤ USD 500 y Score ≥ 650" --> OK["APROBADA_AUTOMATICA (< 90 s)<br/>→ creditos.credito.aprobado"]
  J -- "Monto > USD 500" --> REV["REVISION_MANUAL<br/>(evidencia SHAP + fraude precargada)"]
```

## 5. Esquema de Event Sourcing y CQRS (`ms-modulo1`, MVP 1 y MVP 4)

```mermaid
erDiagram
  EVENTO_CREDITO {
    int id PK
    string streamId "Indexado (solicitud)"
    int version "UNIQUE(streamId, version)"
    string tipo "SolicitudRecibida | ScoreCalculado | ..."
    json datos "entradas, SHAP, pesos, monto"
    json actor "usuario, rol"
    datetime fecha
    string hashPrevio "GENESIS o hash anterior"
    string hash "SHA-256 encadenado"
    string firma "Firma Ed25519 (MVP 4)"
  }
  SOLICITUD_VISTA {
    int id PK
    string clienteDoc "AES-256-GCM"
    string clienteNombre
    string canal "APP | COMERCIO"
    float monto
    int plazoMeses
    string estado
    int score
    string banda "A | B | C | D"
    string riesgoFraude
    float tasa
    int tiempoDecisionMs
  }
  EVENTO_CREDITO ||--o{ SOLICITUD_VISTA : "proyecta / reconstruye"
```

## 6. Despliegue Activo-Activo en Dos Regiones Geográficas (Data Residency Local)

```mermaid
flowchart TB
  U(["Usuarios · Analistas · Inversionistas · Superintendencia"]) --> GSLB["Balanceador Global DNS / Anycast<br/>(Activo-Activo · Failover automático)"]

  subgraph RA["Región A — Activa (Dentro del país · Data Residency)"]
    K8A["Kubernetes A<br/>Gateway · M1..M6 (M2 Blue/Green)"]
    KFA[("Kafka Cluster A")]
    DBA[("PostgreSQL A · AES-256-GCM<br/>db_modulo1..6 (Biometría solo en M6)")]
    K8A <--> KFA
    K8A --- DBA
  end

  subgraph RB["Región B — Activa (Dentro del país · Data Residency)"]
    K8B["Kubernetes B<br/>Gateway · M1..M6 (M2 Blue/Green)"]
    KFB[("Kafka Cluster B")]
    DBB[("PostgreSQL B · AES-256-GCM<br/>db_modulo1..6 (Biometría solo en M6)")]
    K8B <--> KFB
    K8B --- DBB
  end

  GSLB --> K8A
  GSLB --> K8B
  KFA <-->|"Replicación MirrorMaker 2"| KFB
  DBA <-->|"Replicación TLS 1.3"| DBB
```

## 7. Diseño de la Estrategia de Circuit Breaker (Buró IBM Z SOAP)

```mermaid
stateDiagram-v2
  [*] --> CERRADO
  CERRADO --> CERRADO : SOAP OK (< 3 s) / guarda CacheBuro (24 h)
  CERRADO --> ABIERTO : 3 fallos o timeouts consecutivos
  ABIERTO --> ABIERTO : 15 s activos → sirve CacheBuro o SIN_BURO (-40 pts)
  ABIERTO --> SEMIABIERTO : Transcurren 15 s (ventana de enfriamiento)
  SEMIABIERTO --> CERRADO : 1 llamada de prueba exitosa (< 3 s)
  SEMIABIERTO --> ABIERTO : Falla la llamada de prueba (reinicia 15 s)
```

| Componente / Parámetro | Valor diseñado | Implementación en `ms-modulo2` |
|---|---|---|
| **Rate Limiter (Token Bucket)** | Máx. **10 consultas/s** | `src/buro/rate-limiter.ts` |
| **Timeout SOAP** | **3.000 ms** (protege SLA < 60 s ante latencias de 8–15 s) | `src/buro/soap-client.ts` |
| **Umbral de apertura** | **3 fallos/timeouts consecutivos** → `ABIERTO` | `src/buro/circuit-breaker.ts` |
| **Tiempo en estado `ABIERTO`** | **15 segundos** → pasa a `SEMIABIERTO` (1 prueba) | `src/buro/circuit-breaker.ts` |
| **Caché inteligente (`CacheBuro`)** | TTL **24 horas** por documento (`fuenteBuro = CACHE`) | `src/buro/buro.service.ts` |
| **Fallback sin caché** | `fuenteBuro = SIN_BURO` con penalización conservadora (**−40 pts**) | `src/scoring/motor-scoring.ts` |
| **Observabilidad y demo** | `GET /buro/estado` y `POST /buro/simulacion` | `src/buro/buro.controller.ts` |
