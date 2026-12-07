import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsObject, IsOptional, IsString } from 'class-validator';

/** Sobre (envelope) común de TODOS los eventos del sistema. */
export class EventoDto {
  @ApiProperty({ example: '7f1c2a9e-1b7a-4d55-9a51-3c2f0f6b2a10' })
  @IsString()
  id!: string;

  @ApiProperty({ example: 'modulo1.registro.creado', description: 'Topic / tipo: <modulo>.<entidad>.<accion>' })
  @IsString()
  tipo!: string;

  @ApiProperty({ example: 'modulo1' })
  @IsString()
  origen!: string;

  @ApiProperty({ example: '2026-12-08T14:05:00.000Z' })
  @IsOptional()
  @IsISO8601()
  fecha?: string;

  @ApiProperty({ example: { id: 1, codigo: 'M1-0001', estado: 'PENDIENTE' } })
  @IsObject()
  datos!: Record<string, unknown>;
}
