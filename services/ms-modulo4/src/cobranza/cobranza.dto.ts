import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListarPlanesDto {
  @ApiPropertyOptional({ enum: ['VIGENTE', 'EN_MORA', 'REESTRUCTURADO', 'CANCELADO'] })
  @IsOptional() @IsIn(['VIGENTE', 'EN_MORA', 'REESTRUCTURADO', 'CANCELADO']) estado?: string;
  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D'] })
  @IsOptional() @IsIn(['A', 'B', 'C', 'D']) segmento?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) diasMoraMin?: number;
}
export class PagoDto {
  @ApiPropertyOptional({ description: 'UUID para reintentar el mismo pago sin duplicarlo' }) @IsOptional() @IsUUID() referencia?: string;
  @ApiProperty() @IsInt() @Min(1) cuotaId!: number;
  @ApiProperty({ example: 100 }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1e10) monto!: number;
  @ApiProperty({ enum: ['BILLETERA', 'CUENTA', 'CORRESPONSAL'] }) @IsIn(['BILLETERA', 'CUENTA', 'CORRESPONSAL']) canal!: string;
}
export class MoraDto {
  @ApiPropertyOptional({ description: 'Fecha ISO para simular el paso de días; nunca retrocede el plan' })
  @IsOptional() @IsISO8601() fecha?: string;
}
export class RecordatorioDto {
  @ApiProperty({ enum: ['WHATSAPP', 'SMS', 'EMAIL'] }) @IsIn(['WHATSAPP', 'SMS', 'EMAIL']) canal!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(500) mensaje?: string;
}
export class AcuerdoDto {
  @ApiPropertyOptional({ example: 'Compromiso de pago para el próximo viernes' }) @IsOptional() @IsString() @MinLength(3) @MaxLength(1000) detalle?: string;
  @ApiPropertyOptional({ example: 250 }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1e10) monto?: number;
}
export class ReestructurarDto extends AcuerdoDto {
  @ApiProperty({ example: 12 }) @IsInt() @Min(1) @Max(600) plazoMeses!: number;
}
export class ReporteDto {
  @ApiPropertyOptional({ example: '2026-12', description: 'Predeterminado: mes UTC actual' }) @IsOptional() @IsString() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) periodo?: string;
}
