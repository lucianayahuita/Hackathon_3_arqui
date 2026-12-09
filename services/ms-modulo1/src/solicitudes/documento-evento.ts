import { ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, randomBytes } from 'crypto';

/** Formato AES-256-GCM compartido para el transporte interno M1 → M2. */
export function cifrarDocumentoEvento(documento: string, claveLocalHex: string) {
  const clave = process.env.EVENT_ENCRYPTION_KEY
    ? Buffer.from(process.env.EVENT_ENCRYPTION_KEY, 'base64')
    : Buffer.from(claveLocalHex, 'hex');
  if (clave.length !== 32) throw new ServiceUnavailableException('EVENT_ENCRYPTION_KEY debe contener 32 bytes en Base64');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', clave, iv);
  const contenido = Buffer.concat([cipher.update(documento, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${contenido.toString('base64')}`;
}
