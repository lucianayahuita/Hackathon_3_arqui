/**
 * ÚNICO lugar con el nombre del sistema, títulos, iconos y rutas de los módulos.
 * Dueño: Axl. Alineado al plan oficial de NeoLend Financial Corp. en main.
 */
import {
  Banknote,
  Gauge,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

export const SISTEMA = {
  nombre: "NeoLend",
  sigla: "NL",
  lema: "Crédito digital inclusivo en minutos",
  materia: "Arquitectura de Software · Hackathon Final · NeoLend Financial Corp.",
};

export type ModKey = "m1" | "m2" | "m3" | "m4" | "m5" | "m6";

export type Modulo = {
  key: ModKey;
  slug: string; // carpeta en app/ y en services/ms-<slug>
  titulo: string;
  corto: string;
  descripcion: string;
  icono: LucideIcon;
  href: string;
  puerto: number;
  mvp: 1 | 2 | 3 | 4;
  front: "Luciana" | "Axl";
  back: "Jean" | "Laura" | "Elias";
};

export const MODULOS: Modulo[] = [
  {
    key: "m1",
    slug: "modulo1",
    titulo: "Créditos",
    corto: "Créditos",
    descripcion: "Solicitudes digitales, aprobación ≤ USD 500, revisión manual, Event Sourcing y auditoría firmada.",
    icono: Landmark,
    href: "/modulo1",
    puerto: 3001,
    mvp: 1,
    front: "Axl",
    back: "Jean",
  },
  {
    key: "m2",
    slug: "modulo2",
    titulo: "Motor de Scoring",
    corto: "Scoring",
    descripcion: "Fuentes alternativas, SHAP explicable (300–850), Circuit Breaker buró y modelos azul/verde.",
    icono: Gauge,
    href: "/modulo2",
    puerto: 3002,
    mvp: 1,
    front: "Luciana",
    back: "Laura",
  },
  {
    key: "m3",
    slug: "modulo3",
    titulo: "Desembolsos",
    corto: "Desembolsos",
    descripcion: "Desembolso multicanal idempotente (billetera, cuenta, corresponsal) con reintentos.",
    icono: Banknote,
    href: "/modulo3",
    puerto: 3003,
    mvp: 2,
    front: "Luciana",
    back: "Elias",
  },
  {
    key: "m4",
    slug: "modulo4",
    titulo: "Cobranza",
    corto: "Cobranza",
    descripcion: "Planes de cuotas, pagos, mora, recordatorios WhatsApp/SMS/email, acuerdos y reporte a buró.",
    icono: ReceiptText,
    href: "/modulo4",
    puerto: 3004,
    mvp: 2,
    front: "Axl",
    back: "Jean",
  },
  {
    key: "m5",
    slug: "modulo5",
    titulo: "Inversionistas",
    corto: "Inversionistas",
    descripcion: "Portal en tiempo real (read model CQRS): TIR, morosidad por segmento, flujo proyectado y exposición.",
    icono: TrendingUp,
    href: "/modulo5",
    puerto: 3005,
    mvp: 3,
    front: "Luciana",
    back: "Laura",
  },
  {
    key: "m6",
    slug: "modulo6",
    titulo: "Fraude y Educación",
    corto: "Fraude/Edu",
    descripcion: "Verificación biométrica local (data residency), identidades robadas y cursos gamificados.",
    icono: ShieldCheck,
    href: "/modulo6",
    puerto: 3006,
    mvp: 3,
    front: "Axl",
    back: "Elias",
  },
];

export const INICIO = { titulo: "Panel de analítica", href: "/", icono: LayoutDashboard };

export function modulo(key: ModKey): Modulo {
  return MODULOS.find((m) => m.key === key)!;
}
