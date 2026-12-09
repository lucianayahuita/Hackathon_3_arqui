import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export type Rol = 'SOLICITANTE' | 'ANALISTA' | 'COBRANZA' | 'INVERSIONISTA' | 'SUPERINTENDENCIA' | 'COMERCIO' | 'ADMIN' | 'INTERNO';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);
export const INTERNOS: Rol[] = ['ANALISTA', 'COBRANZA', 'SUPERINTENDENCIA', 'ADMIN', 'INTERNO'];

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const permitidos = this.reflector.getAllAndOverride<Rol[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!permitidos?.length) return true;

    const req = ctx.switchToHttp().getRequest();
    const cabecera = (req.headers['x-rol'] as string | undefined)?.trim().toUpperCase();
    const rol = (cabecera || 'INTERNO') as Rol;
    if (permitidos.includes(rol)) return true;

    throw new ForbiddenException(
      `Acceso denegado: el rol ${cabecera || '(sin rol)'} no puede realizar esta acción. Permitido para: ${permitidos
        .filter((r) => r !== 'INTERNO')
        .join(', ')}`,
    );
  }
}

export function usuarioDe(req: { headers: Record<string, unknown> }) {
  return { usuario: String(req.headers['x-usuario'] ?? 'sistema'), rol: String(req.headers['x-rol'] ?? 'INTERNO') };
}
