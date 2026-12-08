import { Inject, Injectable, InternalServerErrorException, Optional } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';

@Injectable()
export class CifradoService {
  private readonly clave: Buffer;

  constructor(@Optional() @Inject('ENCRYPTION_KEY_OVERRIDE') claveOverride?: string) {
    const claveBase64 = claveOverride ?? process.env.ENCRYPTION_KEY;
    const clave = claveBase64 ? Buffer.from(claveBase64, 'base64') : Buffer.alloc(0);
    if (clave.length !== 32) {
      throw new InternalServerErrorException('ENCRYPTION_KEY debe contener 32 bytes codificados en Base64');
    }
    this.clave = clave;
  }

  cifrar(valor: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.clave, iv);
    const contenido = Buffer.concat([cipher.update(valor, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${contenido.toString('base64')}`;
  }

  descifrar(valor: string) {
    const [version, iv64, tag64, contenido64] = valor.split(':');
    if (version !== 'v1' || !iv64 || !tag64 || !contenido64) throw new Error('Texto cifrado inválido');
    const decipher = createDecipheriv('aes-256-gcm', this.clave, Buffer.from(iv64, 'base64'));
    decipher.setAuthTag(Buffer.from(tag64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(contenido64, 'base64')), decipher.final()]).toString('utf8');
  }

  hash(valor: string) {
    return createHmac('sha256', this.clave).update(valor).digest('hex');
  }
}
