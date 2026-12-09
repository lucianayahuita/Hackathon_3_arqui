import test from 'node:test';
import assert from 'node:assert/strict';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function contexto(rol?: string): ExecutionContext {
  return {
    getHandler: () => (() => undefined),
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ headers: rol ? { 'x-rol': rol } : {} }) }),
  } as unknown as ExecutionContext;
}

test('permite roles autorizados y rechaza roles no permitidos con 403', () => {
  const reflector = { getAllAndOverride: () => ['INVERSIONISTA', 'ADMIN'] } as unknown as Reflector;
  const guard = new RolesGuard(reflector);
  assert.equal(guard.canActivate(contexto('inversionista')), true);
  assert.equal(guard.canActivate(contexto('ADMIN')), true);
  assert.throws(() => guard.canActivate(contexto('SOLICITANTE')), ForbiddenException);
  assert.throws(() => guard.canActivate(contexto()), ForbiddenException);
});
