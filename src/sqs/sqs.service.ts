import { Inject, Injectable } from '@nestjs/common';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { SQS_CLIENT, SQS_QUEUE_URL } from './sqs-consumer.types';

@Injectable()
export class SqsService {
  constructor(
    @Inject(SQS_CLIENT) private readonly client: SQSClient,
    @Inject(SQS_QUEUE_URL) private readonly queueUrl: string,
  ) {}

  async sendMessage(body: string): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: body,
      }),
    );
  }
}
