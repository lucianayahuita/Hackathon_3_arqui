import { PrismaClient, RanuraModelo } from '@prisma/client';
import { createCipheriv, createHmac, randomBytes } from 'crypto';

const prisma = new PrismaClient();
const clave = Buffer.from(process.env.ENCRYPTION_KEY ?? '', 'base64');
if (clave.length !== 32) throw new Error('ENCRYPTION_KEY debe contener 32 bytes codificados en Base64');
const hashDocumento = (valor: string) => createHmac('sha256', clave).update(valor).digest('hex');
const cifrarDocumento = (valor: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', clave, iv);
  const contenido = Buffer.concat([cipher.update(valor, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${contenido.toString('base64')}`;
};
const pesos = {
  pagoServiciosPct: 2.4,
  antiguedadTelefoniaMeses: 0.018,
  recargasMes: 0.09,
  transaccionesBilletera: 0.025,
  comprasEcommerce: 0.035,
  devolucionesEcommerce: -0.16,
};

async function main() {
  await prisma.modeloScoring.upsert({
    where: { version: 'v1.0' },
    update: {},
    create: { version: 'v1.0', ranura: RanuraModelo.AZUL, activo: true, pesos, intercepto: -2.1, umbral: 650, activadoEn: new Date() },
  });
  await prisma.modeloScoring.upsert({
    where: { version: 'v1.1' },
    update: {},
    create: { version: 'v1.1', ranura: RanuraModelo.VERDE, activo: false, pesos: { ...pesos, pagoServiciosPct: 2.55 }, intercepto: -2.15, umbral: 650 },
  });
  for (let i = 1; i <= 15; i++) {
    const documento = `DOC-${String(i).padStart(4, '0')}`;
    await prisma.perfilAlternativo.upsert({
      where: { documentoHash: hashDocumento(documento) },
      update: {},
      create: {
        documento: cifrarDocumento(documento),
        documentoHash: hashDocumento(documento),
        pagoServiciosPct: Math.min(1, 0.55 + i * 0.03),
        antiguedadTelefoniaMeses: 8 + i * 5,
        recargasMes: 2 + (i % 7),
        transaccionesBilletera: 4 + i * 2,
        comprasEcommerce: 1 + i,
        devolucionesEcommerce: i % 4 === 0 ? 2 : 0,
      },
    });
  }
  console.log('Seed M2 OK: 2 modelos y 15 perfiles alternativos');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
