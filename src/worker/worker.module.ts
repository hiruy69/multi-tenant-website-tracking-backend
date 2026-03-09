import {
  Inject,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { SqsModule } from '../sqs/sqs.module';
import { EventConsumerHandler } from './event-consumer.service';
import { SQSClient } from '@aws-sdk/client-sqs';
import { Consumer } from 'sqs-consumer';
import { SQS_CLIENT, SQS_QUEUE_URL } from '../sqs/sqs-consumer.types';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    SqsModule.forRoot({ isGlobal: true }),
  ],
  providers: [EventConsumerHandler],
})
export class WorkerModule implements OnModuleInit, OnModuleDestroy {
  private consumer: Consumer;
  private readonly logger = new Logger('SqsConsumer');
  private batchSize: number;

  constructor(
    @Inject(SQS_CLIENT) private readonly client: SQSClient,
    @Inject(SQS_QUEUE_URL) private readonly queueUrl: string,
    private readonly handler: EventConsumerHandler,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.batchSize = this.config.get<number>('SQS_BATCH_SIZE', 10);

    this.consumer = Consumer.create({
      queueUrl: this.queueUrl,
      sqs: this.client,
      batchSize: this.batchSize,
      waitTimeSeconds: this.config.get<number>('SQS_WAIT_TIME_SECONDS', 20),
      visibilityTimeout: this.config.get<number>('SQS_VISIBILITY_TIMEOUT', 60),
      pollingCompleteWaitTimeMs: this.config.get<number>(
        'SQS_POLLING_COMPLETE_WAIT_MS',
        10_000,
      ),
      handleMessage: async (message) => {
        if (message.Body) {
          await this.handler.handleMessage(message.Body);
        }
      },
    });

    this.consumer.on('error', (err) => {
      this.logger.error('Consumer error', err.message);
    });

    this.consumer.on('timeout_error', (err) => {
      this.logger.error('Consumer timeout error', err.message);
    });

    this.consumer.on('processing_error', (err) => {
      this.logger.error(
        'Message processing failed, will retry after visibility timeout',
        err.message,
      );
    });

    this.consumer.start();
    this.logger.log(`Consumer started (batchSize=${this.batchSize})`);
  }

  // consumer.stop() only prevents new polls; it emits "stopped" immediately
  // even if the current poll or handler is still running. pollingCompleteWaitTimeMs
  // tells the consumer how long to wait for in-flight work to finish before
  // emitting "stopped". During that wait it emits "waiting_for_polling_to_complete"
  // every second, and "waiting_for_polling_to_complete_timeout_exceeded" if the
  // timeout elapses first.
  onModuleDestroy(): Promise<void> {
    this.logger.log('Consumer stopping gracefully...');
    this.consumer.stop();

    this.consumer.once('waiting_for_polling_to_complete', () => {
      this.logger.log('Waiting for in-flight messages to complete...');
    });

    this.consumer.once(
      'waiting_for_polling_to_complete_timeout_exceeded',
      () => {
        this.logger.warn('Graceful shutdown timed out, continuing shutdown');
      },
    );

    return new Promise<void>((resolve) => {
      this.consumer.once('stopped', () => {
        this.logger.log('Consumer stopped');
        resolve();
      });
    });
  }
}
