import { Body, Controller, ForbiddenException, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CalcularScoreDto, ListarScoresQuery } from './dto/scoring.dto';
import { ScoringService } from './scoring.service';

@ApiTags('scores')
@ApiHeader({ name: 'x-rol', required: false, description: 'ADMIN para uso manual; las llamadas internas pueden omitirlo' })
@Controller('scores')
@UseGuards(RolesGuard)
export class ScoringController {
  constructor(private scoring: ScoringService) {}
  @Post()
  @ApiOperation({ summary: 'Calcula y persiste un score explicable' })
  calcular(@Body() dto: CalcularScoreDto, @Headers('x-rol') rol?: string) {
    if (rol && rol.toUpperCase() !== 'ADMIN') throw new ForbiddenException('Solo ADMIN puede calcular scores manualmente');
    return this.scoring.calcular(dto);
  }
  @Get()
  @Roles('ANALISTA', 'SUPERINTENDENCIA')
  @ApiOperation({ summary: 'Lista decisiones con entradas, versión y aportes SHAP' })
  listar(@Query() query: ListarScoresQuery) { return this.scoring.listar(query.limit); }
  @Get(':solicitudId')
  @Roles('ANALISTA', 'SUPERINTENDENCIA')
  @ApiOperation({ summary: 'Obtiene la decisión de una solicitud' })
  obtener(@Param('solicitudId') solicitudId: string) { return this.scoring.obtener(solicitudId); }
}
