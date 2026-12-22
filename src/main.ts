import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from '@core/infrastructure/filters/global-exception.filter';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Límite de payload ampliado para documentos (PDF) enviados en base64
  app.use(json({ limit: '15mb' }));
  app.use(urlencoded({ extended: true, limit: '15mb' }));

  // Seguridad HTTP y CORS
  app.use(helmet());
  app.enableCors();

  // Validación estricta global en DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Manejo de errores estandarizado RFC 7807
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Graceful Shutdown para cerrar sockets de Baileys ordenadamente
  app.enableShutdownHooks();

  // Documentación OpenAPI / Swagger
  const swaggerConfig = new DocumentBuilder()
    .setTitle('WhatsApp Multi-Session Enterprise API')
    .setDescription(
      'Servicio REST & Event-Driven construido con NestJS 11, Baileys, Supabase, Redis y RabbitMQ',
    )
    .setVersion('1.0.0')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  logger.log(`Server running on http://localhost:${port}`);
  logger.log(`Swagger OpenAPI docs available at http://localhost:${port}/docs`);
}

bootstrap();
