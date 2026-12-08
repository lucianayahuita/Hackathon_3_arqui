import assert from 'node:assert/strict';
import test from 'node:test';
import { CircuitBreaker } from './circuit-breaker';
import { RateLimiter } from './rate-limiter';
import { SoapClient } from './soap-client';

test('abre tras tres fallos y permite una prueba HALF_OPEN a los 15 segundos', async () => {
  let ahora = 0;
  const circuito = new CircuitBreaker(3, 15_000, () => ahora);
  for (let i = 0; i < 3; i++) await assert.rejects(() => circuito.ejecutar(async () => { throw new Error('fallo'); }));
  assert.equal(circuito.estado().estado, 'OPEN');
  await assert.rejects(() => circuito.ejecutar(async () => true), /CIRCUITO_ABIERTO/);
  ahora = 15_000;
  assert.equal(circuito.estado().estado, 'HALF_OPEN');
  assert.equal(await circuito.ejecutar(async () => 'ok'), 'ok');
  assert.equal(circuito.estado().estado, 'CLOSED');
});

test('limita a diez solicitudes y repone tokens a razón de diez por segundo', () => {
  let ahora = 0;
  const limite = new RateLimiter(10, 10, () => ahora);
  for (let i = 0; i < 10; i++) assert.equal(limite.consumir(), true);
  assert.equal(limite.consumir(), false);
  ahora = 100;
  assert.equal(limite.consumir(), true);
});

test('cancela la llamada SOAP al alcanzar el timeout', async () => {
  const transporte = async (_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('abortado'), { name: 'AbortError' })));
  });
  const cliente = new SoapClient('http://buro', transporte, 10);
  await assert.rejects(() => cliente.consultar('DOC-1'), /TIMEOUT_BURO/);
});
