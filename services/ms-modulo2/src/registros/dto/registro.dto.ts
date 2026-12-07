import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export const ESTADOS = ['PENDIENTE', 'EN_PROCESO', 'COMPLETADO', 'RECHAZADO'] as const;

export class CrearRegistroDto {
  @ApiProperty({ example: 'M1-0100' })
  @IsString()
  @MinLength(3)
  codigo!: string;

  @ApiProperty({ example: 'Solicitud de ejemplo' })
  @IsString()
  @MinLength(3)
  nombre!: string;

  @ApiPropertyOptional({ example: 250.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monto?: number;
}

export class ActualizarRegistroDto extends PartialType(CrearRegistroDto) {}

export class CambiarEstadoDto {
  @ApiProperty({ enum: ESTADOS })
  @IsIn(ESTADOS)
  estado!: (typeof ESTADOS)[number];
}

/** Lección 4: nada de ParseIntPipe({optional}) en query — DTO con @IsOptional + @Type. */
export class ListarRegistrosQuery {
  @ApiPropertyOptional({ enum: ESTADOS })
  @IsOptional()
  @IsIn(ESTADOS)
  estado?: string;

  @ApiPropertyOptional({ description: 'Busca en código o nombre' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'Incluir dados de baja' })
  @IsOptional()
  @IsIn(['true', 'false'])
  incluirInactivos?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
