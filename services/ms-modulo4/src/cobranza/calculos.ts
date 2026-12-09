import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const centavos = (valor: unknown) => Math.round(Number(valor) * 100);
export const dinero = (valor: number) => valor / 100;
export const diaUTC = (fecha: Date) => new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
export const diasEntre = (desde: Date, hasta: Date) => Math.round((diaUTC(hasta).getTime() - diaUTC(desde).getTime()) / 86400000);

export function sumarMeses(fecha: Date, meses: number) {
  const ultimo = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + meses, Math.min(fecha.getUTCDate(), ultimo)));
}

export function planFrances(monto: number, tasa: number, meses: number, fecha: Date, inicio = 1) {
  if (!Number.isFinite(monto) || monto <= 0 || monto > 1e10 || !Number.isFinite(tasa) || tasa < 0 || tasa > 100 || !Number.isInteger(meses) || meses < 1 || meses > 600 || !Number.isFinite(fecha.getTime())) {
    throw new BadRequestException('Monto, tasa anual (0–100), plazo (1–600 meses) o fecha inválidos');
  }
  let saldo = centavos(monto);
  if (saldo < meses) throw new BadRequestException('El capital debe permitir al menos un centavo por cuota');
  const tasaMensual = tasa / 1200;
  const fija = Math.round(tasaMensual ? saldo * tasaMensual / (1 - Math.pow(1 + tasaMensual, -meses)) : saldo / meses);
  return Array.from({ length: meses }, (_, indice) => {
    const interes = Math.round(saldo * tasaMensual);
    const capital = indice === meses - 1 ? saldo : Math.min(saldo - (meses - indice - 1), Math.max(1, fija - interes));
    saldo -= capital;
    return { numero: inicio + indice, vence: sumarMeses(fecha, indice + 1), capital: dinero(capital), interes: dinero(interes), total: dinero(capital + interes) };
  });
}

/** Distribuye excedentes hacia adelante, sin admitir pagos superiores a la deuda. */
export function distribuirPago(cuotas: { id: number; total: unknown; pagado: unknown }[], monto: number) {
  let resto = centavos(monto);
  const saldo = cuotas.reduce((s, c) => s + centavos(c.total) - centavos(c.pagado), 0);
  if (!Number.isSafeInteger(resto) || resto <= 0 || resto > saldo) throw new BadRequestException('El pago debe ser positivo y no superar el saldo pendiente desde la cuota elegida');
  return cuotas.flatMap(c => {
    const aplicado = Math.min(resto, centavos(c.total) - centavos(c.pagado));
    resto -= aplicado;
    return aplicado > 0 ? [{ cuotaId: c.id, monto: dinero(aplicado), pagado: dinero(centavos(c.pagado) + aplicado) }] : [];
  });
}

export function presentar(valor: any): any {
  if (Prisma.Decimal.isDecimal(valor)) return valor.toNumber();
  if (valor instanceof Date || valor === null || typeof valor !== 'object') return valor;
  if (Array.isArray(valor)) return valor.map(presentar);
  return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, presentar(v)]));
}
