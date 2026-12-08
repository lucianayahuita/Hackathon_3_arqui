/**
 * Cliente HTTP hacia el gateway (/api/mN/*). Envía cabeceras x-rol y x-usuario
 * del rol activo en localStorage y muestra toast con el mensaje del backend.
 * Dueño: Axl.
 */
import { toast } from "sonner";
import type { ModKey } from "./modules";
import { ROLES } from "./rol";

export * from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Opciones = { silencioso?: boolean };

function headersRol(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const id = localStorage.getItem("hack.rol");
  if (!id) return {};
  const rol = ROLES.find((r) => r.id === id);
  return {
    "x-rol": id.toUpperCase(),
    "x-usuario": rol?.usuario ?? id,
  };
}

async function request<T>(mod: ModKey, path: string, init: RequestInit = {}, op: Opciones = {}): Promise<T> {
  const url = `/api/${mod}${path.startsWith("/") ? path : `/${path}`}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...headersRol(),
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    const e = new ApiError(0, `No se pudo contactar al servicio ${mod.toUpperCase()}`);
    if (!op.silencioso) toast.error(e.message);
    throw e;
  }
  if (!res.ok) {
    let mensaje = `Error ${res.status} en ${mod.toUpperCase()}`;
    try {
      const body = await res.json();
      const m = body?.message;
      mensaje = Array.isArray(m) ? m.join(" · ") : (m ?? mensaje);
    } catch {
      /* respuesta sin JSON (p. ej. servicio caído detrás del gateway) */
    }
    const e = new ApiError(res.status, mensaje);
    if (!op.silencioso) toast.error(mensaje);
    throw e;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(mod: ModKey, path: string, op?: Opciones) => request<T>(mod, path, {}, op),
  post: <T>(mod: ModKey, path: string, body?: unknown, op?: Opciones) =>
    request<T>(mod, path, { method: "POST", body: JSON.stringify(body ?? {}) }, op),
  patch: <T>(mod: ModKey, path: string, body?: unknown, op?: Opciones) =>
    request<T>(mod, path, { method: "PATCH", body: JSON.stringify(body ?? {}) }, op),
  del: <T>(mod: ModKey, path: string, op?: Opciones) => request<T>(mod, path, { method: "DELETE" }, op),
};
