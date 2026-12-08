import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../comun/roles';
import { EducacionService } from './educacion.service';

type Peticion = { headers: Record<string, unknown> };

export class AvanzarDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  modulos?: number;
}

export class RankingQuery {
  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

function usuario(req: Peticion) {
  const u = String(req.headers['x-usuario'] ?? '').trim();
  if (!u) throw new BadRequestException('Falta la cabecera x-usuario (solicitante)');
  return u;
}

@ApiTags('educación financiera')
@ApiHeader({ name: 'x-rol', required: false })
@ApiHeader({ name: 'x-usuario', required: false })
@Controller()
export class EducacionController {
  constructor(private service: EducacionService) {}

  @Get('cursos')
  @Roles('SOLICITANTE', 'ADMIN')
  cursos(@Req() req: Peticion) {
    const esSolicitante = String(req.headers['x-rol'] ?? '').toUpperCase() === 'SOLICITANTE';
    return this.service.cursos(esSolicitante ? String(req.headers['x-usuario'] ?? '') || undefined : undefined);
  }

  @Post('cursos/:id/progreso')
  @Roles('SOLICITANTE')
  avanzar(@Param('id', ParseIntPipe) id: number, @Body() dto: AvanzarDto, @Req() req: Peticion) {
    return this.service.avanzar(usuario(req), id, dto.modulos ?? 1);
  }

  @Get('perfil')
  @Roles('SOLICITANTE')
  perfil(@Req() req: Peticion) {
    return this.service.perfil(usuario(req));
  }

  @Get('ranking')
  @Roles('SOLICITANTE', 'ADMIN')
  ranking(@Query() q: RankingQuery) {
    return this.service.ranking(q.limit ?? 10);
  }
}
