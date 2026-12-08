import { Module } from '@nestjs/common';
import { EducacionController } from './educacion.controller';
import { EducacionService } from './educacion.service';

@Module({ controllers: [EducacionController], providers: [EducacionService] })
export class EducacionModule {}
