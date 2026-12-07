# Diagramas (Mermaid) — borradores genéricos

> Renombrar M1–M6 con los nombres reales. Se ven en GitHub/VS Code; para el PDF exportar con https://mermaid.live.
> Dueños: C4 y despliegue **Axl** · secuencia y modelo de datos **Elias**.

## C4 — Nivel 1: Contexto

```mermaid
C4Context
  title Contexto del sistema
  Person(usuario, "Usuario por rol", "Admin, Operador, Supervisor, Analista")
  System(sis, "Sistema Hackathon", "Plataforma de microservicios orientada a eventos")
  System_Ext(ext, "Sistema externo", "Opcional según el kata")
  Rel(usuario, sis, "Usa", "HTTPS")
  Rel(sis, ext, "Integra", "HTTP")
```

## C4 — Nivel 2: Contenedores

```mermaid
flowchart LR
  U([Usuario]) -->|HTTPS| WEB[apps/web<br/>Next.js 15<br/>Front + API Gateway :3000]
  WEB -->|/api/m1| M1[ms-modulo1<br/>NestJS :3001]
  WEB -->|/api/m2| M2[ms-modulo2<br/>:3002]
  WEB -->|/api/m3| M3[ms-modulo3<br/>:3003]
  WEB -->|/api/m4| M4[ms-modulo4<br/>:3004]
  WEB -->|/api/m5| M5[ms-modulo5<br/>:3005]
  WEB -->|/api/m6| M6[ms-modulo6<br/>:3006]
  M1 -- modulo1.* --> K[(Redpanda / Kafka<br/>:9092)]
  M3 -- modulo3.* --> K
  K -- modulo1.* --> M2 & M4
  K -- modulo3.* --> M5 & M6
  M1 --- D1[(db_modulo1)]
  M2 --- D2[(db_modulo2)]
  M3 --- D3[(db_modulo3)]
  M4 --- D4[(db_modulo4)]
  M5 --- D5[(db_modulo5)]
  M6 --- D6[(db_modulo6)]
  M1 -. Plan B POST /eventos .-> M2
```

## Secuencia — flujo crítico (MVP 1)

```mermaid
sequenceDiagram
  autonumber
  actor U as Operador
  participant W as Web (Gateway)
  participant M1 as ms-modulo1
  participant DB1 as db_modulo1
  participant K as Redpanda
  participant M2 as ms-modulo2
  U->>W: Completa formulario "Nuevo"
  W->>M1: POST /api/m1/registros
  M1->>M1: Valida DTO + regla de negocio
  alt regla incumplida
    M1-->>W: 400 {message}
    W-->>U: toast de error
  else válido
    M1->>DB1: INSERT registro + auditoría
    M1->>K: publish modulo1.registro.creado
    alt Kafka caído
      M1->>M2: Plan B POST /eventos
    end
    M1-->>W: 201 Registro
    W-->>U: toast de éxito
    K-->>M2: consume evento
    M2->>M2: procesar() idempotente + reacción
  end
```

## Despliegue en la nube (propuesta)

```mermaid
flowchart TB
  subgraph Nube["Nube (ej. AWS / GCP / Azure)"]
    LB[Load Balancer / CDN] --> WEB[Contenedor web<br/>Next.js]
    subgraph K8s["Cluster de contenedores (ECS/K8s)"]
      WEB --> S1[ms-modulo1..6<br/>réplicas por servicio]
    end
    S1 --> RDS[(Postgres gestionado<br/>una BD por servicio)]
    S1 <--> MSK[(Kafka gestionado<br/>MSK / Confluent / Redpanda Cloud)]
    S1 --> OBS[Logs y métricas]
  end
  U([Usuarios]) --> LB
```

## Modelo de datos (por servicio) — plantilla

```mermaid
erDiagram
  REGISTRO {
    int id PK
    string codigo UK
    string nombre
    string estado
    float monto
    boolean activo
    datetime creadoEn
  }
  AUDITORIA {
    int id PK
    string accion
    string entidad
    string entidadId
    json detalle
    datetime fecha
  }
  EVENTO_RECIBIDO {
    string id PK
    string tipo
    string origen
    json datos
    string canal
    datetime fecha
  }
```
