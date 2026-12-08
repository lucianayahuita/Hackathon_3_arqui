import assert from 'node:assert/strict';
import test from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';

const contexto = (rol?: string) => ({
  getHandler: () => ({}), getClass: () => ({}),
  switchToHttp: () => ({ getRequest: () => ({ headers: rol ? { 'x-rol': rol } : {} }) }),
}) as any;

test('permite roles declarados y rechaza roles no autorizados', () => {
  const guard = new RolesGuard({ getAllAndOverride: () => ['ADMIN'] } as any);
  assert.equal(guard.canActivate(contexto('ADMIN')), true);
  assert.throws(() => guard.canActivate(contexto('ANALISTA')), ForbiddenException);
});
