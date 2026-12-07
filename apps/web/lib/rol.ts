"use client";

/**
 * Selección de rol SIMULADA (sin contraseña, localStorage). La autenticación
 * real queda fuera de alcance y se documenta como límite del prototipo.
 * Los roles se renombran al llegar el kata. Dueña: Luciana.
 */
import { useSyncExternalStore } from "react";

export type RolId = "admin" | "operador" | "supervisor" | "analista";

export type Rol = {
  id: RolId;
  nombre: string;
  usuario: string;
  descripcion: string;
  rutas: "*" | string[]; // hrefs permitidos ("/" = panel de analítica)
};

export const ROLES: Rol[] = [
  { id: "admin", nombre: "Administrador", usuario: "Admin General", descripcion: "Acceso total a todos los módulos y al panel.", rutas: "*" },
  { id: "operador", nombre: "Operador", usuario: "Operador de turno", descripcion: "Registra y opera el flujo principal (M1–M3).", rutas: ["/", "/modulo1", "/modulo2", "/modulo3"] },
  { id: "supervisor", nombre: "Supervisor", usuario: "Supervisor de área", descripcion: "Seguimiento y control (M4–M6).", rutas: ["/", "/modulo4", "/modulo5", "/modulo6"] },
  { id: "analista", nombre: "Analista", usuario: "Analista de datos", descripcion: "Solo consulta el panel de analítica.", rutas: ["/"] },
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

/** undefined = aún no hidratado (servidor); null = sin rol. */
export function useRol(): Rol | null | undefined {
  const id = useSyncExternalStore(suscribir, leer, () => undefined as unknown as RolId | null);
  if (id === undefined) return undefined;
  return ROLES.find((r) => r.id === id) ?? null;
}

export function puedeVer(rol: Rol | null | undefined, href: string) {
  if (!rol) return false;
  if (href === "/ingresar") return true;
  if (rol.rutas === "*") return true;
  return rol.rutas.some((r) => (r === "/" ? href === "/" : href === r || href.startsWith(`${r}/`)));
}
