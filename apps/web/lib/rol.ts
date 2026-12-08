"use client";

/**
 * Selección de rol SIMULADA (sin contraseña, localStorage). La autenticación
 * real queda fuera de alcance (límite del prototipo, ADR-010); la autorización
 * se valida en el backend con las cabeceras x-rol / x-usuario que envía api.ts
 * (el id del rol en MAYÚSCULAS). Dueña: Luciana.
 */
import { useSyncExternalStore } from "react";

export type RolId = "solicitante" | "analista" | "cobranza" | "inversionista" | "superintendencia" | "comercio" | "admin";

export type Rol = {
  id: RolId;
  nombre: string;
  usuario: string;
  descripcion: string;
  rutas: "*" | string[]; // hrefs permitidos ("/" = panel de analítica). El primero es la pantalla de entrada.
};

export const ROLES: Rol[] = [
  {
    id: "solicitante",
    nombre: "Solicitante",
    usuario: "María Elena Quispe",
    descripcion: "Solicita crédito con su documento, sigue sus cuotas y completa cursos.",
    rutas: ["/modulo1", "/modulo6"],
  },
  {
    id: "analista",
    nombre: "Analista de riesgo",
    usuario: "Ana Gutiérrez",
    descripcion: "Revisa créditos mayores a USD 500, el score con SHAP, fraude y desembolsos.",
    rutas: ["/", "/modulo1", "/modulo2", "/modulo3", "/modulo6"],
  },
  {
    id: "cobranza",
    nombre: "Gestor de cobranza",
    usuario: "Diego Salazar",
    descripcion: "Gestiona la mora, recordatorios, acuerdos de pago y reestructuraciones.",
    rutas: ["/", "/modulo4"],
  },
  {
    id: "inversionista",
    nombre: "Inversionista",
    usuario: "Fondo Andino Inclusión I",
    descripcion: "Consulta en tiempo real la TIR, morosidad, flujo y exposición de su fondo.",
    rutas: ["/modulo5"],
  },
  {
    id: "superintendencia",
    nombre: "Superintendencia",
    usuario: "Superintendencia de Bancos",
    descripcion: "Audita la trazabilidad firmada de las decisiones de crédito y el modelo.",
    rutas: ["/", "/modulo1/auditoria", "/modulo2", "/modulo5"],
  },
  {
    id: "comercio",
    nombre: "Comercio afiliado",
    usuario: "Tienda Afiliada La Paz",
    descripcion: "Registra solicitudes de crédito desde el punto de venta.",
    rutas: ["/modulo1"],
  },
  {
    id: "admin",
    nombre: "Administrador",
    usuario: "Admin · Data Science",
    descripcion: "Acceso total: modelos azul/verde, simulación del buró y salud de servicios.",
    rutas: "*",
  },
];

const CLAVE = "hack.rol";
const EVENTO = "hack-rol";

export function guardarRol(id: RolId) {
  localStorage.setItem(CLAVE, id);
  window.dispatchEvent(new Event(EVENTO));
}

export function cerrarSesion() {
  localStorage.removeItem(CLAVE);
  window.dispatchEvent(new Event(EVENTO));
}

function leer(): RolId | null {
  return (localStorage.getItem(CLAVE) as RolId | null) ?? null;
}

function suscribir(cb: () => void) {
  window.addEventListener(EVENTO, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENTO, cb);
    window.removeEventListener("storage", cb);
  };
}

/** undefined = aún no hidratado (servidor); null = sin rol (o rol antiguo no válido). */
export function useRol(): Rol | null | undefined {
  const id = useSyncExternalStore(suscribir, leer, () => undefined as unknown as RolId | null);
  if (id === undefined) return undefined;
  return ROLES.find((r) => r.id === id) ?? null;
}

/** Pantalla a la que entra cada rol después de ingresar. */
export function rutaInicial(rol: Rol): string {
  return rol.rutas === "*" ? "/" : rol.rutas[0];
}

export function puedeVer(rol: Rol | null | undefined, href: string) {
  if (!rol) return false;
  if (href === "/ingresar") return true;
  if (rol.rutas === "*") return true;
  return rol.rutas.some((r) => (r === "/" ? href === "/" : href === r || href.startsWith(`${r}/`)));
}

/** El rol puede ejecutar acciones de escritura (botones habilitados); el backend igual valida. */
export function puedeOperar(rol: Rol | null | undefined, ...permitidos: RolId[]) {
  return !!rol && (rol.id === "admin" || permitidos.includes(rol.id));
}
