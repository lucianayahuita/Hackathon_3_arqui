import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

function clave(): Buffer {
  const env = process.env.CIFRADO_CLAVE ?? '';
  if (/^[0-9a-fA-F]{64}$/.test(env)) return Buffer.from(env, 'hex');
  return createHash('sha256').update(env || 'neolend-dev-clave-solo-prototipo').digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave(), iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), datos].map((b) => b.toString('base64')).join('.');
}

export function descifrar(guardado: string): string {
  const [iv, tag, datos] = guardado.split('.').map((p) => Buffer.from(p, 'base64'));
  const d = createDecipheriv('aes-256-gcm', clave(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(datos), d.final()]).toString('utf8');
}

export function enmascarar(guardado: string): string {
  try {
    const t = descifrar(guardado);
    return t.length <= 4 ? '****' : `****${t.slice(-4)}`;
  } catch {
    return '****';
  }
}
