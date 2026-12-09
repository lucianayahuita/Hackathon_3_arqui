import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from './roles.guard';
import { CrearSolicitudDto, ListarSolicitudesDto, ResolverRevisionDto } from './solicitudes.dto';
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

  @Get(':id/eventos')
  @Roles('ANALISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Stream inmutable de eventos (Event Sourcing) de una solicitud' })
  eventos(@Param('id') id: string) {
    return this.service.eventosDe(id);
  }

  @Post(':id/aprobar')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Aprobar manualmente una solicitud en REVISION_MANUAL' })
  aprobar(@Param('id') id: string, @Body() dto: ResolverRevisionDto, @Headers('x-usuario') usuario: string, @Headers('x-rol') rol: string) {
    return this.service.resolverRevision(id, 'aprobar', dto.motivo, usuario, rol);
  }

  @Post(':id/rechazar')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Rechazar manualmente una solicitud en REVISION_MANUAL' })
  rechazar(@Param('id') id: string, @Body() dto: ResolverRevisionDto, @Headers('x-usuario') usuario: string, @Headers('x-rol') rol: string) {
    return this.service.resolverRevision(id, 'rechazar', dto.motivo, usuario, rol);
  }
}
