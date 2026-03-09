import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

const logger = new Logger('Worker');

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  logger.log('Worker ready');
}

bootstrap().catch((e) => {
  logger.error('Worker fatal', e instanceof Error ? e.stack : String(e));
  process.exit(1);
});
