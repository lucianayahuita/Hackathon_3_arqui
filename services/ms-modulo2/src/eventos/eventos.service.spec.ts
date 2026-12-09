import assert from 'node:assert/strict';
import test from 'node:test';
import { EventosService } from './eventos.service';
import { CifradoEventosService } from '../seguridad/cifrado-eventos.service';
import { randomBytes } from 'node:crypto';

test('no procesa dos veces un evento con el mismo id', async () => {
  let creado = false;
  let calculos = 0;
  const prisma = {
    eventoRecibido: {
      findUnique: async () => creado ? ({ id: 'evt-1' }) : null,
      create: async () => { creado = true; },
      findMany: async () => [],
    },
  };
  const scoring = {
    calcular: async () => { calculos += 1; return { solicitudId: 'S1', score: 650, banda: 'B', shap: [], entradas: {}, modeloVersion: 'v1.0', fuenteBuro: 'CACHE', duracionMs: 1 }; },
    registrarBono: async () => ({}),
  };
  process.env.EVENT_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const cifrado = new CifradoEventosService();
  const servicio = new EventosService(prisma as any, scoring as any, cifrado);
  const evento = { id: 'evt-1', tipo: 'creditos.solicitud.recibida', origen: 'modulo1', datos: { solicitudId: 'S1', documento: cifrado.cifrar('D1') } };
  (servicio as any).publicar = async () => ({});
  assert.deepEqual(await servicio.procesar(evento, 'http'), { duplicado: false });
  assert.deepEqual(await servicio.procesar(evento, 'http'), { duplicado: true });
  assert.equal(calculos, 1);
});

test('descifra solo en memoria y conserva el sobre cifrado', async () => {
  process.env.EVENT_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const cifrado = new CifradoEventosService();
  let recibido: any;
  let calculado: any;
  const prisma = { eventoRecibido: {
    findUnique: async () => null,
    create: async ({ data }: any) => { recibido = data; },
  } };
  const scoring = { calcular: async (dto: any) => {
    calculado = dto;
    return { solicitudId: dto.solicitudId, score: 700, banda: 'B', shap: [], entradas: {}, modeloVersion: 'v1.0', fuenteBuro: 'CACHE', duracionMs: 1 };
  } };
  const servicio = new EventosService(prisma as any, scoring as any, cifrado);
  (servicio as any).publicar = async () => ({});
  const documento = cifrado.cifrar('DOC-SEGURO');
  await servicio.procesar({ id: 'evt-cifrado', tipo: 'creditos.solicitud.recibida', origen: 'modulo1', datos: { solicitudId: 'S2', documento } }, 'http');
  assert.equal(calculado.documento, 'DOC-SEGURO');
  assert.equal(recibido.datos.documento, documento);
  assert.ok(!JSON.stringify(recibido).includes('DOC-SEGURO'));
});

test('un documento en claro o cifrado con otra clave no se confirma ni calcula', async () => {
  process.env.EVENT_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const otraClave = new CifradoEventosService();
  process.env.EVENT_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const cifrado = new CifradoEventosService();
  let escrituras = 0;
  let calculos = 0;
  const prisma = { eventoRecibido: { findUnique: async () => null, create: async () => { escrituras++; } } };
  const scoring = { calcular: async () => { calculos++; } };
  const servicio = new EventosService(prisma as any, scoring as any, cifrado);
  for (const documento of ['DOC-CLARO', otraClave.cifrar('DOC-SEGURO')]) {
    await assert.rejects(servicio.procesar({ id: 'evt-invalido', tipo: 'creditos.solicitud.recibida', origen: 'modulo1', datos: { solicitudId: 'S3', documento } }, 'http'), /Documento del evento inválido/);
  }
  assert.equal(escrituras, 0);
  assert.equal(calculos, 0);
});
