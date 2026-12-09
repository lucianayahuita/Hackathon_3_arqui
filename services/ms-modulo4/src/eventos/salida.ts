import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
export function encolar(tx: Prisma.TransactionClient, tipo: string, datos: Prisma.InputJsonObject) {
  return tx.eventoSalida.create({ data: { id: randomUUID(), tipo, datos } });
}
