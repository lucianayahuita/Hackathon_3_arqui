import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: false } }),
  );

  const nombre = process.env.SERVICE_NAME ?? 'Servicio de Créditos';
  const config = new DocumentBuilder()
    .setTitle(nombre)
    .setDescription(`API de ${nombre} (${process.env.MODULE_KEY}). Ver contracts/${process.env.MODULE_KEY}.md`)
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  Logger.log(`${nombre} en http://localhost:${port} · Swagger /docs`, 'Bootstrap');
}
bootstrap();
