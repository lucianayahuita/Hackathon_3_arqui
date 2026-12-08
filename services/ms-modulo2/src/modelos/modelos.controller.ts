import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActivarModeloDto, CrearModeloDto } from './dto/modelos.dto';
import { ModelosService } from './modelos.service';

@ApiTags('modelos')
@ApiHeader({ name: 'x-rol', required: true, enum: ['ANALISTA', 'SUPERINTENDENCIA', 'ADMIN'] })
@Controller('modelos')
@UseGuards(RolesGuard)
export class ModelosController {
  constructor(private modelos: ModelosService) {}
  @Get() @Roles('ANALISTA', 'SUPERINTENDENCIA', 'ADMIN')
  @ApiOperation({ summary: 'Lista versiones, ranuras y modelo activo' })
  listar() { return this.modelos.listar(); }
  @Post() @Roles('ADMIN')
  @ApiOperation({ summary: 'Despliega una versión en la ranura inactiva' })
  crear(@Body() dto: CrearModeloDto) { return this.modelos.crear(dto); }
  @Post('activar') @Roles('ADMIN')
  @ApiOperation({ summary: 'Activa una versión de forma atómica y sin downtime' })
  activar(@Body() dto: ActivarModeloDto) { return this.modelos.activar(dto); }
  @Post('rollback') @Roles('ADMIN')
  @ApiOperation({ summary: 'Restaura la versión activa anterior' })
  rollback() { return this.modelos.rollback(); }
}
