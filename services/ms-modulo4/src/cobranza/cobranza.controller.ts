import { Body, Controller, Get, Headers, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AcuerdoDto, ListarPlanesDto, MoraDto, PagoDto, RecordatorioDto, ReestructurarDto, ReporteDto } from './cobranza.dto';
import { CobranzaService } from './cobranza.service';
import { Roles, RolesGuard } from './roles';

@ApiTags('cobranza')
@ApiHeader({ name: 'x-rol', required: true })
@ApiHeader({ name: 'x-usuario', required: true })
@UseGuards(RolesGuard)
@Controller()
export class CobranzaController {
  constructor(private service: CobranzaService) {}
  @Get('planes/mios') @Roles('SOLICITANTE')
  mios(@Headers('x-usuario') usuario: string) { return this.service.listar({}, usuario); }
  @Get('planes') @Roles('COBRANZA', 'ADMIN')
  listar(@Query() q: ListarPlanesDto) { return this.service.listar(q); }
  @Get('planes/:id') @Roles('COBRANZA', 'ADMIN')
  obtener(@Param('id', ParseIntPipe) id: number) { return this.service.obtener(id); }
  @Post('pagos') @Roles('SOLICITANTE', 'COBRANZA')
  pagar(@Body() dto: PagoDto, @Headers('x-usuario') usuario: string, @Headers('x-rol') rol: string) { return this.service.pagar(dto, usuario, rol); }
  @Post('mora/procesar') @Roles('COBRANZA', 'ADMIN')
  @ApiOperation({ summary: 'Procesa vencimientos y registra recordatorios simulados' })
  mora(@Body() dto: MoraDto) { return this.service.procesarMora(dto.fecha); }
  @Post('planes/:id/recordatorio') @Roles('COBRANZA')
  recordatorio(@Param('id', ParseIntPipe) id: number, @Body() dto: RecordatorioDto, @Headers('x-usuario') usuario: string) { return this.service.recordatorio(id, dto, usuario); }
  @Post('planes/:id/acuerdos') @Roles('COBRANZA')
  acuerdo(@Param('id', ParseIntPipe) id: number, @Body() dto: AcuerdoDto, @Headers('x-usuario') usuario: string) { return this.service.acuerdo(id, dto, usuario); }
  @Post('planes/:id/reestructurar') @Roles('COBRANZA')
  reestructurar(@Param('id', ParseIntPipe) id: number, @Body() dto: ReestructurarDto, @Headers('x-usuario') usuario: string) { return this.service.reestructurar(id, dto, usuario); }
  @Post('reportes/buro') @Roles('COBRANZA', 'ADMIN')
  reporte(@Body() dto: ReporteDto, @Headers('x-usuario') usuario: string) { return this.service.reporte(dto.periodo ?? new Date().toISOString().slice(0, 7), usuario); }
}
