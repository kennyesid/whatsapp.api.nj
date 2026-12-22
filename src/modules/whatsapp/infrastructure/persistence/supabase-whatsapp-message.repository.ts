import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '@shared/database/supabase/supabase.service';
import {
  IWhatsappMessageRepositoryPort,
  SaveWhatsappMessageInput,
} from '../../domain/ports/whatsapp-message.repository.port';

@Injectable()
export class SupabaseWhatsappMessageRepository implements IWhatsappMessageRepositoryPort {
  private readonly logger = new Logger(SupabaseWhatsappMessageRepository.name);
  private readonly tableName = 'whatsapp_messages';

  constructor(private readonly supabaseService: SupabaseService) {}

  async saveMessage(input: SaveWhatsappMessageInput): Promise<void> {
    const { error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .upsert(
        {
          message_uid: input.messageUid,
          session_key: input.sessionKey,
          remote_jid: input.remoteJid,
          direction: input.direction,
          message_type: input.messageType,
          content: input.content,
          media_url: input.mediaUrl ?? null,
          delivery_status: input.deliveryStatus,
          raw_payload: input.rawPayload ?? null,
          state: 1,
        },
        { onConflict: 'message_uid' },
      );

    if (error) {
      this.logger.error(`Error saving message ${input.messageUid} to Supabase`, error);
    }
  }

  async updateDeliveryStatus(messageUid: string, status: string): Promise<void> {
    const { error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .update({ delivery_status: status })
      .eq('message_uid', messageUid)
      .eq('state', 1);

    if (error) {
      this.logger.error(`Error updating delivery status for ${messageUid}`, error);
    }
  }
}
