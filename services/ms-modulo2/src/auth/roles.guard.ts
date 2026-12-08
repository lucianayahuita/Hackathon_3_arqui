import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const permitidos = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!permitidos?.length) return true;
    const rol = context.switchToHttp().getRequest().headers['x-rol'];
    if (!rol || !permitidos.includes(String(rol).toUpperCase())) {
      throw new ForbiddenException('No tienes permisos para realizar esta operación');
    }
    return true;
  }
}
