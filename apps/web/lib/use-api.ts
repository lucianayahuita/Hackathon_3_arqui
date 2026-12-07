"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { ModKey } from "./modules";
import type { Health } from "./types";

/**
 * useApi: GET con fallback SILENCIOSO al mock.
 * Lección 6: arranca en loading (data=null) → la pantalla muestra Skeleton,
 * nunca el mock "de pasada" antes de los datos reales.
 */
export function useApi<T>(mod: ModKey, path: string, mock: T) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [isMock, setIsMock] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const real = await api.get<T>(mod, path, { silencioso: true });
      setData(real);
      setIsMock(false);
    } catch {
      setData(mock);
      setIsMock(true);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod, path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, isMock, reload };
}

/** Salud de un servicio (null = caído / no responde). */
export async function checkHealth(mod: ModKey): Promise<Health | null> {
  try {
    return await api.get<Health>(mod, "/health", { silencioso: true });
  } catch {
    return null;
  }
}
