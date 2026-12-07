/**
 * ÚNICO lugar con el nombre del sistema, títulos, iconos y rutas de los módulos.
 * Dueño: Axl. Cuando llegue el kata, solo se cambian estos textos/iconos.
 */
import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  type LucideIcon,
  Network,
  Radar,
  Truck,
  Users,
} from "lucide-react";

export const SISTEMA = {
  nombre: "Sistema Hackathon",
  sigla: "SH",
  lema: "Plataforma de microservicios orientada a eventos",
  materia: "Arquitectura de Software · Hackathon 3",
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
  { key: "m1", slug: "modulo1", titulo: "Módulo 1 · Central", corto: "Central", descripcion: "Servicio núcleo del flujo crítico. Publica eventos para M2 y M4.", icono: ClipboardList, href: "/modulo1", puerto: 3001, mvp: 1, front: "Axl", back: "Jean" },
  { key: "m2", slug: "modulo2", titulo: "Módulo 2", corto: "Módulo 2", descripcion: "Reacciona a eventos de M1.", icono: Users, href: "/modulo2", puerto: 3002, mvp: 1, front: "Luciana", back: "Laura" },
  { key: "m3", slug: "modulo3", titulo: "Módulo 3", corto: "Módulo 3", descripcion: "Segundo flujo. Publica eventos para M5 y M6.", icono: Boxes, href: "/modulo3", puerto: 3003, mvp: 2, front: "Luciana", back: "Elias" },
  { key: "m4", slug: "modulo4", titulo: "Módulo 4", corto: "Módulo 4", descripcion: "Consume eventos de M1 (series/seguimiento).", icono: Radar, href: "/modulo4", puerto: 3004, mvp: 3, front: "Axl", back: "Jean" },
  { key: "m5", slug: "modulo5", titulo: "Módulo 5", corto: "Módulo 5", descripcion: "Consume eventos de M3.", icono: Truck, href: "/modulo5", puerto: 3005, mvp: 3, front: "Luciana", back: "Laura" },
  { key: "m6", slug: "modulo6", titulo: "Módulo 6", corto: "Módulo 6", descripcion: "Consume eventos de M3 (MVP 4 / bonus).", icono: Network, href: "/modulo6", puerto: 3006, mvp: 4, front: "Axl", back: "Elias" },
];

export const INICIO = { titulo: "Panel de analítica", href: "/", icono: LayoutDashboard };

export function modulo(key: ModKey): Modulo {
  return MODULOS.find((m) => m.key === key)!;
}
