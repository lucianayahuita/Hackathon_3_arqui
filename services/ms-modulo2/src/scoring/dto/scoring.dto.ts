import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength, ValidateNested } from 'class-validator';

export class FuentesAlternativasDto {
  @ApiProperty({ minimum: 0, maximum: 1, example: 0.92 }) @IsNumber() @Min(0) @Max(1) pagoServiciosPct!: number;
  @ApiProperty({ minimum: 0, example: 48 }) @IsInt() @Min(0) antiguedadTelefoniaMeses!: number;
  @ApiProperty({ minimum: 0, example: 6 }) @IsInt() @Min(0) recargasMes!: number;
  @ApiProperty({ minimum: 0, example: 32 }) @IsInt() @Min(0) transaccionesBilletera!: number;
  @ApiProperty({ minimum: 0, example: 14 }) @IsInt() @Min(0) comprasEcommerce!: number;
  @ApiProperty({ minimum: 0, example: 1 }) @IsInt() @Min(0) devolucionesEcommerce!: number;
}
export class CalcularScoreDto {
  @ApiProperty({ example: 'SOL-0001' }) @IsString() @MinLength(3) solicitudId!: string;
  @ApiProperty({ example: 'DOC-0001' }) @IsString() @MinLength(3) documento!: string;
  @ApiPropertyOptional({ type: FuentesAlternativasDto, description: 'Si se omite, usa el perfil persistido' })
  @IsOptional() @ValidateNested() @Type(() => FuentesAlternativasDto) fuentes?: FuentesAlternativasDto;
}
export class ListarScoresQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}
