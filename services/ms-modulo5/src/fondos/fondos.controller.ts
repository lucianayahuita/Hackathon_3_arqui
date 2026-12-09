import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActualizarFondoDto, CrearFondoDto, HistoricoQuery, ListarCreditosQuery } from './dto/fondos.dto';
import { FondosService } from './fondos.service';

@ApiTags('fondos')
@ApiHeader({ name: 'x-rol', required: true, enum: ['INVERSIONISTA', 'SUPERINTENDENCIA', 'ADMIN'] })
@ApiHeader({ name: 'x-usuario', required: false, description: 'Identificador del inversionista para validar propiedad del fondo' })
@Controller('fondos')
@UseGuards(RolesGuard)
export class FondosController {
  constructor(private fondos: FondosService) {}

  @Get()
  @Roles('ADMIN', 'SUPERINTENDENCIA')
  @ApiQuery({ name: 'incluirInactivos', required: false, type: Boolean })
  @ApiOperation({ summary: 'Lista todos los fondos disponibles' })
  listar(@Query('incluirInactivos') incluirInactivos?: string) {
    return this.fondos.listarFondos(incluirInactivos === 'true');
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea un nuevo fondo de inversión' })
  crear(@Body() dto: CrearFondoDto) {
    return this.fondos.crearFondo(dto);
  }

  @Get('mio')
  @Roles('INVERSIONISTA')
  @ApiOperation({ summary: 'Obtiene el fondo asignado al inversionista autenticado (x-usuario)' })
  mio(@Headers('x-usuario') usuario?: string) {
    return this.fondos.obtenerFondoMio(usuario);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Actualiza configuración o aplica baja lógica a un fondo' })
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarFondoDto) {
    return this.fondos.actualizarFondo(id, dto);
  }

  @Get(':id/metricas')
  @Roles('INVERSIONISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Obtiene TIR, morosidad por segmento y exposición del fondo' })
  metricas(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-rol') rol?: string,
    @Headers('x-usuario') usuario?: string,
  ) {
    return this.fondos.obtenerMetricas(id, rol, usuario);
  }

  @Get(':id/flujo')
  @Roles('INVERSIONISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Obtiene flujo de caja proyectado a 12 meses del fondo' })
  flujo(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-rol') rol?: string,
    @Headers('x-usuario') usuario?: string,
  ) {
    return this.fondos.obtenerFlujo(id, rol, usuario);
  }

  @Get(':id/creditos')
  @Roles('INVERSIONISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Lista las posiciones de crédito asignadas al fondo' })
  creditos(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ListarCreditosQuery,
    @Headers('x-rol') rol?: string,
    @Headers('x-usuario') usuario?: string,
  ) {
    return this.fondos.listarCreditos(id, query, rol, usuario);
  }

  @Get(':id/historico')
  @Roles('INVERSIONISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Obtiene los snapshots históricos del fondo para gráficos' })
  historico(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: HistoricoQuery,
    @Headers('x-rol') rol?: string,
    @Headers('x-usuario') usuario?: string,
  ) {
    return this.fondos.obtenerHistorico(id, query.limit ?? 30, rol, usuario);
  }
}
