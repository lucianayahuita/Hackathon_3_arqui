import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'crypto';
import { CifradoService } from './cifrado.service';

test('AES-256-GCM cifra, descifra y usa IV aleatorio', () => {
  const servicio = new CifradoService(randomBytes(32).toString('base64'));
  const primero = servicio.cifrar('DOC-SENSIBLE');
  const segundo = servicio.cifrar('DOC-SENSIBLE');
  assert.notEqual(primero, segundo);
  assert.equal(servicio.descifrar(primero), 'DOC-SENSIBLE');
  assert.equal(servicio.hash('DOC-SENSIBLE'), servicio.hash('DOC-SENSIBLE'));
});

test('rechaza claves que no tengan 32 bytes', () => {
  assert.throws(() => new CifradoService(Buffer.from('corta').toString('base64')), /32 bytes/);
});
