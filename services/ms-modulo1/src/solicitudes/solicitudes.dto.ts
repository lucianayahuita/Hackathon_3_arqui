import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CrearSolicitudDto {
  @ApiProperty({ example: '12345678' })
  @IsString() @MinLength(3) @MaxLength(100)
  documento!: string;

  @ApiProperty({ example: 400 })
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01)
  monto!: number;

  @ApiProperty({ example: 12 })
  @IsInt() @Min(1)
  plazoMeses!: number;

  @ApiPropertyOptional({ example: 'María Quispe' })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(150)
  clienteNombre?: string;

  @ApiPropertyOptional({ enum: ['APP', 'COMERCIO'] })
  @IsOptional() @IsIn(['APP', 'COMERCIO'])
  canal?: string;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  comercioId?: string;
}

export class ListarSolicitudesDto {
  @ApiPropertyOptional({ enum: ['RECIBIDA', 'EN_EVALUACION', 'APROBADA_AUTOMATICA', 'REVISION_MANUAL', 'APROBADA_MANUAL', 'RECHAZADA', 'DESEMBOLSADA', 'EN_COBRANZA'] })
  @IsOptional() @IsIn(['RECIBIDA', 'EN_EVALUACION', 'APROBADA_AUTOMATICA', 'REVISION_MANUAL', 'APROBADA_MANUAL', 'RECHAZADA', 'DESEMBOLSADA', 'EN_COBRANZA'])
  estado?: string;

  @ApiPropertyOptional({ enum: ['APP', 'COMERCIO'] })
  @IsOptional() @IsIn(['APP', 'COMERCIO'])
  canal?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limit?: number;
}

export class ResolverRevisionDto {
  @ApiProperty({ example: 'Evidencia SHAP e historial de servicios públicos favorables' })
  @IsString() @MinLength(5, { message: 'El motivo debe tener al menos 5 caracteres' }) @MaxLength(500)
  motivo!: string;
}
