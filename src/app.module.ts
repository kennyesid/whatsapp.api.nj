import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SupabaseModule } from '@shared/database/supabase/supabase.module';
import { RedisModule } from '@shared/cache/redis/redis.module';
import { RabbitMqModule } from '@shared/messaging/rabbitmq/rabbitmq.module';
import { WhatsappModule } from '@modules/whatsapp/whatsapp.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    SupabaseModule,
    RedisModule,
    RabbitMqModule,
    WhatsappModule,
  ],
})
export class AppModule {}
