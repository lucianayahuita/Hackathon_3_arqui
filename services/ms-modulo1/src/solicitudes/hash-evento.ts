import { createHash } from 'crypto';

/** PostgreSQL JSONB reordena claves: el hash debe usar una representación estable. */
export function jsonEstable(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonEstable).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    return `{${Object.keys(objeto).sort().map(clave => `${JSON.stringify(clave)}:${jsonEstable(objeto[clave])}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

export function hashEvento(hashPrevio: string, streamId: string, version: number, tipo: string, datos: unknown, fecha: Date) {
  return createHash('sha256').update(`${hashPrevio}${streamId}${version}${tipo}${jsonEstable(datos)}${fecha.toISOString()}`).digest('hex');
}
