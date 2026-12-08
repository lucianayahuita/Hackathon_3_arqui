import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsObject, IsString, Max, Min, MinLength } from 'class-validator';

export class CrearModeloDto {
  @ApiProperty({ example: 'v1.2' }) @IsString() @MinLength(2) version!: string;
  @ApiProperty({ example: { pagoServiciosPct: 2.5, antiguedadTelefoniaMeses: 0.02, recargasMes: 0.1, transaccionesBilletera: 0.03, comprasEcommerce: 0.04, devolucionesEcommerce: -0.18 } })
  @IsObject() pesos!: Record<string, number>;
  @ApiProperty({ example: -2.1 }) @IsNumber() intercepto!: number;
  @ApiProperty({ minimum: 300, maximum: 850, example: 650 }) @IsInt() @Min(300) @Max(850) umbral!: number;
}
export class ActivarModeloDto {
  @ApiProperty({ example: 'v1.1' }) @IsString() @MinLength(2) version!: string;
}
