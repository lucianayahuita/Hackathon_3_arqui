import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { Roles, usuarioDe } from '../comun/roles';
import { FraudeService } from './fraude.service';

type Peticion = { headers: Record<string, unknown> };

export class VerificarDto {
  @ApiProperty({ example: 'SOL-0042' })
  @IsString({ message: 'solicitudId debe ser texto' })
  @MinLength(1, { message: 'solicitudId es obligatorio' })
  solicitudId!: string;

  @ApiPropertyOptional({ example: '8000001', description: 'Documento (se hashea con SHA-256; no se guarda en claro)' })
  @IsOptional()
  @IsString()
  documento?: string;

  @ApiPropertyOptional({ description: 'SHA-256 del documento, si el emisor no envía el documento' })
  @IsOptional()
  @IsString()
  documentoHash?: string;

  @ApiPropertyOptional({ example: 'android-7f3a' })
  @IsOptional()
  @IsString()
  dispositivo?: string;

  @ApiPropertyOptional({ type: [Number], description: 'Vector biométrico simulado (128). Si no se envía se deriva del documento.' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(128, { message: 'biometria debe tener 128 valores' })
  @ArrayMaxSize(128, { message: 'biometria debe tener 128 valores' })
  @IsNumber({}, { each: true })
  biometria?: number[];
}

export class ReportarIdentidadDto {
  @ApiProperty({ example: '9123456' })
  @IsString({ message: 'documento debe ser texto' })
  @MinLength(4, { message: 'documento debe tener al menos 4 caracteres' })
  documento!: string;

  @ApiProperty({ example: 'Denuncia policial' })
  @IsString({ message: 'fuente debe ser texto' })
  @MinLength(3, { message: 'fuente debe tener al menos 3 caracteres' })
  fuente!: string;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(128, { message: 'biometria debe tener 128 valores' })
  @ArrayMaxSize(128, { message: 'biometria debe tener 128 valores' })
  @IsNumber({}, { each: true })
  biometria?: number[];
}

export class ListarVerificacionesQuery {
  @ApiPropertyOptional({ enum: ['BAJO', 'MEDIO', 'ALTO'] })
  @IsOptional()
  @IsIn(['BAJO', 'MEDIO', 'ALTO'], { message: 'riesgo debe ser BAJO, MEDIO o ALTO' })
  riesgo?: string;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

@ApiTags('fraude')
@ApiHeader({ name: 'x-rol', required: false, description: 'ANALISTA · ADMIN (sin cabecera = llamada interna)' })
@ApiHeader({ name: 'x-usuario', required: false })
@Controller('fraude')
export class FraudeController {
  constructor(private service: FraudeService) {}

  @Post('verificar')
  @Roles('INTERNO', 'ADMIN')
  @ApiOperation({ summary: 'Verifica una solicitud: biometría local vs identidades robadas + reglas de velocidad (también por evento)' })
  verificar(@Body() dto: VerificarDto, @Req() req: Peticion) {
    return this.service.verificar(dto, usuarioDe(req));
  }

  @Get('verificaciones')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Alertas/verificaciones de fraude (?riesgo=BAJO|MEDIO|ALTO)' })
  listar(@Query() q: ListarVerificacionesQuery) {
    return this.service.listar(q.riesgo, q.limit);
  }

  @Get('verificaciones/:solicitudId')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Detalle con coincidencias y reglas activadas (sin datos biométricos)' })
  detalle(@Param('solicitudId') solicitudId: string) {
    return this.service.detalle(solicitudId);
  }

  @Post('identidades-robadas')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Reporta una identidad robada (se guarda hash del documento + plantilla cifrada)' })
  reportar(@Body() dto: ReportarIdentidadDto, @Req() req: Peticion) {
    return this.service.reportarIdentidad(dto.documento, dto.fuente, dto.biometria, usuarioDe(req));
  }

  @Get('identidades-robadas')
  @Roles('ANALISTA', 'ADMIN')
  @ApiOperation({ summary: 'Identidades robadas reportadas (sin plantillas biométricas)' })
  identidades() {
    return this.service.identidades();
  }
}
