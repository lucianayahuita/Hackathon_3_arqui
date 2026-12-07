import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActualizarRegistroDto, CambiarEstadoDto, CrearRegistroDto, ListarRegistrosQuery } from './dto/registro.dto';
import { RegistrosService } from './registros.service';

@ApiTags('registros')
@Controller('registros')
export class RegistrosController {
  constructor(private service: RegistrosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar (filtros opcionales)' })
  listar(@Query() q: ListarRegistrosQuery) {
    return this.service.listar(q);
  }

  @Get('auditoria')
  @ApiOperation({ summary: 'Bitácora append-only' })
  auditoria() {
    return this.service.auditoria();
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtener(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crear (publica <modulo>.registro.creado)' })
  crear(@Body() dto: CrearRegistroDto) {
    return this.service.crear(dto);
  }

  @Patch(':id')
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarRegistroDto) {
    return this.service.actualizar(id, dto);
  }

  @Patch(':id/estado')
  @ApiOperation({ summary: 'Cambiar estado (regla de transiciones en backend)' })
  cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() dto: CambiarEstadoDto) {
    return this.service.cambiarEstado(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Baja lógica (activo=false)' })
  baja(@Param('id', ParseIntPipe) id: number) {
    return this.service.darDeBaja(id);
  }
}
