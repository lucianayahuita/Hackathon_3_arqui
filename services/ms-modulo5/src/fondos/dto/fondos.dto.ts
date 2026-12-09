import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class LimiteExposicionDto {
  @ApiProperty({ example: 45 })
  @IsNumber() @Min(0) @Max(100)
  A!: number;

  @ApiProperty({ example: 35 })
  @IsNumber() @Min(0) @Max(100)
  B!: number;

  @ApiProperty({ example: 15 })
  @IsNumber() @Min(0) @Max(100)
  C!: number;

  @ApiProperty({ example: 5 })
  @IsNumber() @Min(0) @Max(100)
  D!: number;
}

export class CrearFondoDto {
  @ApiProperty({ example: 'Fondo Andino Inclusión II' })
  @IsString() @IsNotEmpty()
  nombre!: string;

  @ApiPropertyOptional({ example: 'inversionista-andino' })
  @IsOptional() @IsString() @IsNotEmpty()
  inversionistaUsuario?: string;

  @ApiProperty({ example: 150000 })
  @IsNumber() @IsPositive()
  capitalComprometido!: number;

  @ApiProperty({ type: LimiteExposicionDto })
  @ValidateNested()
  @Type(() => LimiteExposicionDto)
  limiteExposicionPct!: LimiteExposicionDto;
}

export class ActualizarFondoDto {
  @ApiPropertyOptional({ example: 'Fondo Andino Inclusión I' })
  @IsOptional() @IsString() @IsNotEmpty()
  nombre?: string;

  @ApiPropertyOptional({ example: 'Inversionista' })
  @IsOptional() @IsString() @IsNotEmpty()
  inversionistaUsuario?: string;

  @ApiPropertyOptional({ example: 300000 })
  @IsOptional() @IsNumber() @IsPositive()
  capitalComprometido?: number;

  @ApiPropertyOptional({ type: LimiteExposicionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LimiteExposicionDto)
  limiteExposicionPct?: LimiteExposicionDto;

  @ApiPropertyOptional({ example: true })
  @IsOptional() @IsBoolean()
  activo?: boolean;
}

export class ListarCreditosQuery {
  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D'] })
  @IsOptional() @IsEnum(['A', 'B', 'C', 'D'])
  banda?: 'A' | 'B' | 'C' | 'D';

  @ApiPropertyOptional({ enum: ['APROBADO', 'DESEMBOLSADO', 'EN_MORA', 'CANCELADO'] })
  @IsOptional() @IsEnum(['APROBADO', 'DESEMBOLSADO', 'EN_MORA', 'CANCELADO'])
  estado?: 'APROBADO' | 'DESEMBOLSADO' | 'EN_MORA' | 'CANCELADO';
}

export class HistoricoQuery {
  @ApiPropertyOptional({ example: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limit?: number;
}
