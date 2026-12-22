import { Injectable, Logger } from '@nestjs/common';
import { SupabaseService } from '@shared/database/supabase/supabase.service';
import { IWhatsappSessionRepositoryPort } from '../../domain/ports/whatsapp-session.repository.port';
import { WhatsappSessionAggregate } from '../../domain/entities/whatsapp-session.entity';
import { SessionConnectionStatus } from '../../domain/value-objects/session-status.vo';

@Injectable()
export class SupabaseWhatsappSessionRepository implements IWhatsappSessionRepositoryPort {
  private readonly logger = new Logger(SupabaseWhatsappSessionRepository.name);
  private readonly tableName = 'whatsapp_sessions';

  constructor(private readonly supabaseService: SupabaseService) {}

  async findBySessionKey(sessionKey: string): Promise<WhatsappSessionAggregate | null> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .select('*')
      .eq('session_key', sessionKey)
      .eq('state', 1)
      .maybeSingle();

    if (error) {
      this.logger.error(`Error finding session ${sessionKey}`, error);
      throw new Error(error.message);
    }

    if (!data) return null;

    return WhatsappSessionAggregate.reconstitute(
      {
        sessionKey: data.session_key,
        phoneNumber: data.phone_number,
        pushName: data.push_name,
        connectionStatus: data.connection_status as SessionConnectionStatus,
        qrCode: data.qr_code,
        qrExpiresAt: data.qr_expires_at ? new Date(data.qr_expires_at) : null,
        lastConnectedAt: data.last_connected_at ? new Date(data.last_connected_at) : null,
        disconnectReason: data.disconnect_reason,
        webhookUrl: data.webhook_url,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
        state: data.state,
      },
      Number(data.id),
    );
  }

  async findAllActiveConnected(): Promise<WhatsappSessionAggregate[]> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .select('*')
      .eq('connection_status', SessionConnectionStatus.CONNECTED)
      .eq('state', 1);

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).map((row) =>
      WhatsappSessionAggregate.reconstitute(
        {
          sessionKey: row.session_key,
          phoneNumber: row.phone_number,
          pushName: row.push_name,
          connectionStatus: row.connection_status as SessionConnectionStatus,
          qrCode: row.qr_code,
          qrExpiresAt: row.qr_expires_at ? new Date(row.qr_expires_at) : null,
          lastConnectedAt: row.last_connected_at ? new Date(row.last_connected_at) : null,
          disconnectReason: row.disconnect_reason,
          webhookUrl: row.webhook_url,
          createdAt: new Date(row.created_at),
          updatedAt: new Date(row.updated_at),
          state: row.state,
        },
        Number(row.id),
      ),
    );
  }

  async upsertSession(session: WhatsappSessionAggregate): Promise<WhatsappSessionAggregate> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .upsert(
        {
          session_key: session.sessionKey,
          connection_status: session.connectionStatus,
          webhook_url: session.webhookUrl,
          state: 1,
        },
        { onConflict: 'session_key' },
      )
      .select('*')
      .single();

    if (error) {
      throw new Error(`Failed to upsert session: ${error.message}`);
    }

    return WhatsappSessionAggregate.reconstitute(
      {
        sessionKey: data.session_key,
        phoneNumber: data.phone_number,
        pushName: data.push_name,
        connectionStatus: data.connection_status as SessionConnectionStatus,
        qrCode: data.qr_code,
        qrExpiresAt: data.qr_expires_at ? new Date(data.qr_expires_at) : null,
        lastConnectedAt: data.last_connected_at ? new Date(data.last_connected_at) : null,
        disconnectReason: data.disconnect_reason,
        webhookUrl: data.webhook_url,
        createdAt: new Date(data.created_at),
        updatedAt: new Date(data.updated_at),
        state: data.state,
      },
      Number(data.id),
    );
  }

  async updateStatus(
    sessionKey: string,
    status: SessionConnectionStatus,
    extra?: {
      qrCode?: string | null;
      qrExpiresAt?: Date | null;
      phoneNumber?: string | null;
      pushName?: string | null;
      disconnectReason?: string | null;
      lastConnectedAt?: Date | null;
    },
  ): Promise<void> {
    const updatePayload: Record<string, unknown> = {
      connection_status: status,
    };

    if (extra?.qrCode !== undefined) updatePayload.qr_code = extra.qrCode;
    if (extra?.qrExpiresAt !== undefined)
      updatePayload.qr_expires_at = extra.qrExpiresAt ? extra.qrExpiresAt.toISOString() : null;
    if (extra?.phoneNumber !== undefined) updatePayload.phone_number = extra.phoneNumber;
    if (extra?.pushName !== undefined) updatePayload.push_name = extra.pushName;
    if (extra?.disconnectReason !== undefined)
      updatePayload.disconnect_reason = extra.disconnectReason;
    if (extra?.lastConnectedAt !== undefined)
      updatePayload.last_connected_at = extra.lastConnectedAt
        ? extra.lastConnectedAt.toISOString()
        : null;

    const { error } = await this.supabaseService
      .getClient()
      .from(this.tableName)
      .update(updatePayload)
      .eq('session_key', sessionKey);

    if (error) {
      this.logger.error(`Failed to update status for ${sessionKey}`, error);
    }
  }

  async softDeleteSession(sessionKey: string): Promise<void> {
    await this.supabaseService
      .getClient()
      .from(this.tableName)
      .update({ state: 0 })
      .eq('session_key', sessionKey);
  }
}
