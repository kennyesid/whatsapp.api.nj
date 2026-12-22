import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqService.name);
  private connection!: amqp.ChannelModel;
  private confirmChannel!: amqp.ConfirmChannel;

  public static readonly EXCHANGE_MAIN = 'whatsapp.commands.exchange';
  public static readonly EXCHANGE_DLX = 'dlx.whatsapp.commands';
  public static readonly QUEUE_OUTBOUND = 'q.whatsapp.outbound-messages.v1';
  public static readonly QUEUE_RETRY_5S = 'q.whatsapp.outbound-messages.retry.5s';
  public static readonly QUEUE_DEAD = 'q.whatsapp.outbound-messages.dead';
  public static readonly ROUTING_KEY_SEND = 'whatsapp.message.send.v1';

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const url = this.configService.get<string>('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672');
    this.connection = await amqp.connect(url);
    this.confirmChannel = await this.connection.createConfirmChannel();

    await this.setupTopology();
    this.logger.log('RabbitMQ topology & Publisher Confirms initialized');
  }

  private async setupTopology(): Promise<void> {
    const ch = this.confirmChannel;

    // 1. Exchanges principales y DLX
    await ch.assertExchange(RabbitMqService.EXCHANGE_MAIN, 'topic', { durable: true });
    await ch.assertExchange(RabbitMqService.EXCHANGE_DLX, 'direct', { durable: true });

    // 2. Cola de Parking Lot (Mensajes muertos tras agotar reintentos)
    await ch.assertQueue(RabbitMqService.QUEUE_DEAD, { durable: true });
    await ch.bindQueue(RabbitMqService.QUEUE_DEAD, RabbitMqService.EXCHANGE_DLX, 'dead');

    // 3. Cola de Retry con TTL 5s que devuelve al Exchange principal
    await ch.assertQueue(RabbitMqService.QUEUE_RETRY_5S, {
      durable: true,
      arguments: {
        'x-message-ttl': 5000,
        'x-dead-letter-exchange': RabbitMqService.EXCHANGE_MAIN,
        'x-dead-letter-routing-key': RabbitMqService.ROUTING_KEY_SEND,
      },
    });
    await ch.bindQueue(RabbitMqService.QUEUE_RETRY_5S, RabbitMqService.EXCHANGE_DLX, 'retry');

    // 4. Cola principal de envíos salientes
    await ch.assertQueue(RabbitMqService.QUEUE_OUTBOUND, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': RabbitMqService.EXCHANGE_DLX,
        'x-dead-letter-routing-key': 'retry',
      },
    });
    await ch.bindQueue(
      RabbitMqService.QUEUE_OUTBOUND,
      RabbitMqService.EXCHANGE_MAIN,
      RabbitMqService.ROUTING_KEY_SEND,
    );
  }

  async publishOutboundMessage(payload: Record<string, unknown>, retryCount = 0): Promise<string> {
    const messageId = uuidv4();
    const content = Buffer.from(
      JSON.stringify({
        messageId,
        schemaVersion: 1,
        timestamp: new Date().toISOString(),
        data: payload,
      }),
    );

    return new Promise((resolve, reject) => {
      this.confirmChannel.publish(
        RabbitMqService.EXCHANGE_MAIN,
        RabbitMqService.ROUTING_KEY_SEND,
        content,
        {
          persistent: true,
          messageId,
          contentType: 'application/json',
          headers: {
            'x-retry-count': retryCount,
            'x-schema-version': '1',
          },
        },
        (err) => {
          if (err) {
            this.logger.error(`Failed to confirm publish for message ${messageId}`, err);
            return reject(err);
          }
          resolve(messageId);
        },
      );
    });
  }

  getChannel(): amqp.ConfirmChannel {
    return this.confirmChannel;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.confirmChannel) await this.confirmChannel.close();
    if (this.connection) await this.connection.close();
  }
}
