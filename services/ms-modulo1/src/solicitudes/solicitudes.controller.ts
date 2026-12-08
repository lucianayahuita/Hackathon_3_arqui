import { Body, Controller, Get, Headers, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from './roles.guard';
import { CrearSolicitudDto, ListarSolicitudesDto } from './solicitudes.dto';
import { SolicitudesService } from './solicitudes.service';

@ApiTags('solicitudes')
@ApiHeader({ name: 'x-rol', required: true })
@ApiHeader({ name: 'x-usuario', required: true })
@UseGuards(RolesGuard)
@Controller('solicitudes')
export class SolicitudesController {
  constructor(private readonly service: SolicitudesService) {}

  @Post()
  @Roles('SOLICITANTE', 'COMERCIO', 'ADMIN')
  @ApiOperation({ summary: 'Registrar solicitud con documento cifrado y evento inmutable' })
  crear(@Body() dto: CrearSolicitudDto, @Headers('x-usuario') usuario: string, @Headers('x-rol') rol: string) {
    return this.service.crear(dto, usuario, rol);
  }

  @Get('mias')
  @Roles('SOLICITANTE')
  mias(@Query() q: ListarSolicitudesDto, @Headers('x-usuario') usuario: string) {
    return this.service.listar(q, usuario);
  }

  @Get()
  @Roles('ANALISTA', 'ADMIN')
  listar(@Query() q: ListarSolicitudesDto) { return this.service.listar(q); }
}
