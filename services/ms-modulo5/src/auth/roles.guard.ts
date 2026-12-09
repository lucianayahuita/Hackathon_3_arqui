import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requeridos = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requeridos?.length) return true;
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const rawRol = req.headers['x-rol'];
    const rol = (Array.isArray(rawRol) ? rawRol[0] : rawRol)?.trim().toUpperCase();
    if (!rol || !requeridos.includes(rol)) {
      throw new ForbiddenException(`Acceso denegado: se requiere rol ${requeridos.join(' o ')}`);
    }
    return true;
  }
}
