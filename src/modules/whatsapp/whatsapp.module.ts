import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';

import { WHATSAPP_SESSION_REPOSITORY } from './domain/ports/whatsapp-session.repository.port';
import { WHATSAPP_MESSAGE_REPOSITORY } from './domain/ports/whatsapp-message.repository.port';
import { WHATSAPP_GATEWAY_PORT } from './domain/ports/whatsapp-gateway.port';

import { SupabaseWhatsappSessionRepository } from './infrastructure/persistence/supabase-whatsapp-session.repository';
import { SupabaseWhatsappMessageRepository } from './infrastructure/persistence/supabase-whatsapp-message.repository';
import { BaileysSessionManager } from './infrastructure/baileys/baileys-session.manager';
// ROJO COMMENT REDIS
// import { OutboundMessageConsumer } from './infrastructure/messaging/outbound-message.consumer';

import { StartSessionHandler } from './application/commands/start-session.command';
import { LogoutSessionHandler } from './application/commands/logout-session.command';
import { SendMessageHandler } from './application/commands/send-message.command';
import { SendDocumentHandler } from './application/commands/send-document.command';
import { GetSessionStatusHandler } from './application/queries/get-session-status.query';

import { WhatsappSessionsV1Controller } from './infrastructure/http/controllers/whatsapp-sessions.v1.controller';
import { WhatsappMessagesV1Controller } from './infrastructure/http/controllers/whatsapp-messages.v1.controller';

const CommandHandlers = [StartSessionHandler, LogoutSessionHandler, SendMessageHandler, SendDocumentHandler];
const QueryHandlers = [GetSessionStatusHandler];

@Module({
  imports: [CqrsModule],
  controllers: [WhatsappSessionsV1Controller, WhatsappMessagesV1Controller],
  providers: [
    ...CommandHandlers,
    ...QueryHandlers,
    // ROJO COMMENT REDIS
    // OutboundMessageConsumer,
    {
      provide: WHATSAPP_SESSION_REPOSITORY,
      useClass: SupabaseWhatsappSessionRepository,
    },
    {
      provide: WHATSAPP_MESSAGE_REPOSITORY,
      useClass: SupabaseWhatsappMessageRepository,
    },
    {
      provide: WHATSAPP_GATEWAY_PORT,
      useClass: BaileysSessionManager,
    },
  ],
})
export class WhatsappModule {}
