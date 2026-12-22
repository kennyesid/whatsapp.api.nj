import { Injectable, Inject, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsumeMessage } from 'amqplib';
import { RabbitMqService } from '@shared/messaging/rabbitmq/rabbitmq.service';
import { RedisService } from '@shared/cache/redis/redis.service';
import {
  IWhatsappGatewayPort,
  WHATSAPP_GATEWAY_PORT,
} from '../../domain/ports/whatsapp-gateway.port';

@Injectable()
export class OutboundMessageConsumer implements OnModuleInit {
  private readonly logger = new Logger(OutboundMessageConsumer.name);

  constructor(
    private readonly rabbitMqService: RabbitMqService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    @Inject(WHATSAPP_GATEWAY_PORT)
    private readonly whatsappGateway: IWhatsappGatewayPort,
  ) {}

  async onModuleInit(): Promise<void> {
    const channel = this.rabbitMqService.getChannel();
    await channel.prefetch(1);

    await channel.consume(
      RabbitMqService.QUEUE_OUTBOUND,
      async (msg: ConsumeMessage | null) => {
        if (!msg) return;
        await this.handleMessage(msg);
      },
      { noAck: false },
    );

    this.logger.log(`Consuming outbound WhatsApp messages from ${RabbitMqService.QUEUE_OUTBOUND}`);
  }

  private async handleMessage(msg: ConsumeMessage): Promise<void> {
    const channel = this.rabbitMqService.getChannel();
    const messageId = msg.properties.messageId ?? 'unknown';
    const retryCount = Number(msg.properties.headers?.['x-retry-count'] ?? 0);

    try {
      // Idempotencia estricta con Redis
      const isFirstExecution = await this.redisService.checkAndSetIdempotency(messageId);
      if (!isFirstExecution) {
        this.logger.warn(`Duplicate RabbitMQ message ${messageId} skipped.`);
        channel.ack(msg);
        return;
      }

      const parsed = JSON.parse(msg.content.toString()) as {
        data: { sessionKey: string; toPhoneNumber: string; text: string };
      };

      await this.whatsappGateway.sendTextMessage(parsed.data);

      // Rate limit anti-ban entre mensajes salientes en cola
      const rateLimitMs = this.configService.get<number>('BAILEYS_MESSAGE_RATE_LIMIT_MS', 1200);
      await new Promise((resolve) => setTimeout(resolve, rateLimitMs));

      channel.ack(msg);
    } catch (error) {
      this.logger.error(`Failed processing outbound message ${messageId} (retry ${retryCount})`, error);

      if (retryCount >= 3) {
        // Enviar a cola de mensajes muertos (Parking Lot)
        channel.publish(RabbitMqService.EXCHANGE_DLX, 'dead', msg.content, {
          persistent: true,
          messageId,
          headers: { 'x-retry-count': retryCount, 'x-error': (error as Error).message },
        });
        channel.ack(msg);
      } else {
        // NACK sin requeue -> RabbitMQ lo enruta automáticamente al DLX -> q.retry.5s
        channel.nack(msg, false, false);
      }
    }
  }
}
