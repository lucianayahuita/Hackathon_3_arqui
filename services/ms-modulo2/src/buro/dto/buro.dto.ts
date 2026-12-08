import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';

export class SimulacionBuroDto {
  @ApiProperty({ example: false }) @IsBoolean() caido!: boolean;
  @ApiProperty({ minimum: 0, maximum: 15000, example: 1000 }) @IsInt() @Min(0) @Max(15000) latenciaMs!: number;
}
