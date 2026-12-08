import { Module } from '@nestjs/common';
import { FraudeController } from './fraude.controller';
import { FraudeService } from './fraude.service';

@Module({ controllers: [FraudeController], providers: [FraudeService] })
export class FraudeModule {}
