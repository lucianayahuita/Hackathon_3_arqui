import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, Min, MinLength } from 'class-validator';

export const CANALES = ['BILLETERA', 'CUENTA', 'CORRESPONSAL'] as const;
export type Canal = (typeof CANALES)[number];
export const ESTADOS = ['PENDIENTE', 'EN_PROCESO', 'COMPLETADO', 'FALLIDO'] as const;

export class CrearDesembolsoDto {
  @ApiProperty({ example: 'SOL-0042' })
  @IsString({ message: 'creditoId debe ser texto' })
  @MinLength(1, { message: 'creditoId es obligatorio' })
  creditoId!: string;

  @ApiProperty({ example: 'María Quispe' })
  @IsString({ message: 'beneficiario debe ser texto' })
  @MinLength(2, { message: 'beneficiario debe tener al menos 2 caracteres' })
  beneficiario!: string;

  @ApiProperty({ example: 450 })
  @IsNumber({}, { message: 'monto debe ser numérico' })
  @IsPositive({ message: 'monto debe ser mayor a 0' })
  monto!: number;

  @ApiPropertyOptional({ enum: CANALES, example: 'BILLETERA' })
  @IsOptional()
  @IsIn(CANALES, { message: 'canal debe ser BILLETERA, CUENTA o CORRESPONSAL' })
  canal?: Canal;

  @ApiPropertyOptional({ example: '71234567' })
  @IsOptional()
  @IsString()
  destino?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  plazoMeses?: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsNumber()
  tasa?: number;
}

export class ReintentarDto {
  @ApiPropertyOptional({ enum: CANALES })
  @IsOptional()
  @IsIn(CANALES, { message: 'canal debe ser BILLETERA, CUENTA o CORRESPONSAL' })
  canal?: Canal;
}

export class ListarDesembolsosQuery {
  @ApiPropertyOptional({ enum: ESTADOS })
  @IsOptional()
  @IsIn(ESTADOS)
  estado?: string;

  @ApiPropertyOptional({ enum: CANALES })
  @IsOptional()
  @IsIn(CANALES)
  canal?: string;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class ActualizarCanalDto {
  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  habilitado?: boolean;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  tasaFalloPct?: number;

  @ApiPropertyOptional({ example: 300 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  latenciaMs?: number;

  @ApiPropertyOptional({ example: 1.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  comision?: number;
}
