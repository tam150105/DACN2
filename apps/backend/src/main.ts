import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { isDatabaseEnabled, loadRootEnv } from './database/load-env';

async function bootstrap() {
  loadRootEnv();
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = Number(process.env.BACKEND_PORT ?? 3000);
  await app.listen(port);
  console.log(
    `DACN2 Backend listening on http://localhost:${port}/api/v1 (${
      isDatabaseEnabled() ? 'MongoDB connected' : 'Seed fallback mode'
    })`,
  );
}

bootstrap();
