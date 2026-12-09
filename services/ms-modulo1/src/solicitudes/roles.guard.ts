import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const Roles = (...roles: string[]) => SetMetadata('roles', roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<string[]>('roles', [context.getHandler(), context.getClass()]) ?? [];
    const { headers } = context.switchToHttp().getRequest();
    if (!roles.includes(headers['x-rol']) || typeof headers['x-usuario'] !== 'string' || !headers['x-usuario'].trim()) {
      throw new ForbiddenException('Acceso denegado: se requiere un rol autorizado y el usuario');
    }
    return true;
  }
}
