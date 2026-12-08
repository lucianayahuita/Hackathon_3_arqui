import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { INTERNOS, Roles, usuarioDe } from '../comun/roles';
import { ActualizarCanalDto, Canal, CrearDesembolsoDto, ListarDesembolsosQuery, ReintentarDto } from './dto';
import { DesembolsosService } from './desembolsos.service';

type Peticion = { headers: Record<string, unknown> };

@ApiTags('desembolsos')
@ApiHeader({ name: 'x-rol', required: false, description: 'SOLICITANTE · ANALISTA · COBRANZA · INVERSIONISTA · SUPERINTENDENCIA · COMERCIO · ADMIN (sin cabecera = llamada interna)' })
@ApiHeader({ name: 'x-usuario', required: false })
@Controller('desembolsos')
export class DesembolsosController {
  constructor(private service: DesembolsosService) {}

  @Get()
  @Roles('ANALISTA', 'ADMIN')
  listar(@Query() q: ListarDesembolsosQuery) {
    return this.service.listar(q);
  }

  @Get('auditoria')
  @Roles('ADMIN', 'SUPERINTENDENCIA')
  auditoria() {
    return this.service.auditoria();
  }

  @Get(':id')
  @Roles('ANALISTA', 'ADMIN')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtener(id);
  }

  @Post()
  @Roles('ADMIN', 'INTERNO')
  crear(@Body() dto: CrearDesembolsoDto, @Req() req: Peticion) {
    return this.service.crear(dto, usuarioDe(req));
  }

  @Post(':id/reintentar')
  @Roles('ANALISTA', 'ADMIN')
  reintentar(@Param('id', ParseIntPipe) id: number, @Body() dto: ReintentarDto, @Req() req: Peticion) {
    return this.service.reintentar(id, dto.canal, usuarioDe(req));
  }
}

@ApiTags('canales')
@ApiHeader({ name: 'x-rol', required: false })
@ApiHeader({ name: 'x-usuario', required: false })
@Controller('canales')
export class CanalesController {
  constructor(private service: DesembolsosService) {}

  @Get()
  @Roles(...INTERNOS)
  listar() {
    return this.service.listarCanales();
  }

  @Patch(':canal')
  @Roles('ADMIN')
  actualizar(@Param('canal') canal: string, @Body() dto: ActualizarCanalDto, @Req() req: Peticion) {
    return this.service.actualizarCanal(canal.toUpperCase() as Canal, dto, usuarioDe(req));
  }
}
