import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
export const Roles = (...roles: string[]) => SetMetadata('roles', roles);
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<string[]>('roles', [ctx.getHandler(), ctx.getClass()]) ?? [];
    const { headers } = ctx.switchToHttp().getRequest();
    if (!roles.includes(headers['x-rol']) || typeof headers['x-usuario'] !== 'string' || !headers['x-usuario'].trim()) {
      throw new ForbiddenException('Acceso denegado: rol no autorizado o usuario ausente');
    }
    return true;
  }
}
