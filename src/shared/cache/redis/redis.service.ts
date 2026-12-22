import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const redisUrl = this.configService.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });

    this.client.on('connect', () => this.logger.log('Connected to Redis'));
    this.client.on('error', (err) => this.logger.error('Redis connection error', err));
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit();
    }
  }

  getClient(): Redis {
    return this.client;
  }

  /**
   * Adquiere un Distributed Lock usando SET NX PX.
   * Retorna el token del lock si se adquirió, o null si ya está tomado por otro nodo.
   */
  async acquireLock(resourceKey: string, ttlMs = 15000): Promise<string | null> {
    const token = uuidv4();
    const result = await this.client.set(resourceKey, token, 'PX', ttlMs, 'NX');
    return result === 'OK' ? token : null;
  }

  /**
   * Libera el lock de forma atómica usando script Lua verificando el propietario (token).
   */
  async releaseLock(resourceKey: string, token: string): Promise<boolean> {
    const luaScript = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    const res = await this.client.eval(luaScript, 1, resourceKey, token);
    return res === 1;
  }

  /**
   * Deduplicación idempotente de mensajes RabbitMQ
   */
  async checkAndSetIdempotency(messageId: string, ttlSeconds = 86400): Promise<boolean> {
    const key = `whatsapp-svc:idempotency:${messageId}:v1`;
    const result = await this.client.set(key, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }
}
