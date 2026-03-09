import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SQSClient } from '@aws-sdk/client-sqs';
import { SQS_CLIENT, SQS_QUEUE_URL } from './sqs-consumer.types';
import { SqsService } from './sqs.service';
interface forRootOptions {
  isGlobal: boolean;
}
@Module({})
export class SqsModule {
  static forRoot(options?: forRootOptions): DynamicModule {
    return {
      module: SqsModule,
      global: options?.isGlobal,
      providers: [
        {
          provide: SQS_CLIENT,
          inject: [ConfigService],
          useFactory: (config: ConfigService) => {
            const endpoint = config.get<string>('AWS_ENDPOINT_URL');
            return new SQSClient({
              region: config.getOrThrow<string>('AWS_REGION'),
              ...(endpoint && { endpoint }),
              credentials: {
                accessKeyId: config.getOrThrow<string>('AWS_ACCESS_KEY_ID')!,
                secretAccessKey: config.getOrThrow<string>(
                  'AWS_SECRET_ACCESS_KEY',
                )!,
              },
            });
          },
        },
        SqsService,
        {
          provide: SQS_QUEUE_URL,
          inject: [ConfigService],
          useFactory: (config: ConfigService) =>
            config.getOrThrow<string>('SQS_QUEUE_URL'),
        },
      ],
      exports: [SQS_CLIENT, SQS_QUEUE_URL, SqsService],
    };
  }
}
