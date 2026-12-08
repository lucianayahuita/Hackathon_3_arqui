import { createHash } from 'crypto';

export const DIMENSION = 128;

export function normalizarDocumento(doc: string) {
  return doc.trim().toUpperCase().replace(/[\s.\-]/g, '');
}

export function hashDocumento(doc: string) {
  return createHash('sha256').update(normalizarDocumento(doc)).digest('hex');
}

export function plantillaDesdeHash(documentoHash: string): number[] {
  let semilla = parseInt(documentoHash.slice(0, 8), 16) >>> 0;
  const rnd = () => {
    semilla = (semilla + 0x6d2b79f5) >>> 0;
    let t = semilla;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: DIMENSION }, () => rnd() * 2 - 1);
}

export function mezclar(a: number[], b: number[], pesoA: number) {
  return a.map((v, i) => pesoA * v + Math.sqrt(1 - pesoA * pesoA) * b[i]);
}

export function similitudCoseno(a: number[], b: number[]) {
  let producto = 0;
  let normaA = 0;
  let normaB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    producto += a[i] * b[i];
    normaA += a[i] * a[i];
    normaB += b[i] * b[i];
  }
  if (!normaA || !normaB) return 0;
  return producto / Math.sqrt(normaA * normaB);
}
