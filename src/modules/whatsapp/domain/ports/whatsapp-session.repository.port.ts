import { WhatsappSessionAggregate } from '../entities/whatsapp-session.entity';
import { SessionConnectionStatus } from '../value-objects/session-status.vo';

export const WHATSAPP_SESSION_REPOSITORY = Symbol('WHATSAPP_SESSION_REPOSITORY');

export interface IWhatsappSessionRepositoryPort {
  findBySessionKey(sessionKey: string): Promise<WhatsappSessionAggregate | null>;
  findAllActiveConnected(): Promise<WhatsappSessionAggregate[]>;
  upsertSession(session: WhatsappSessionAggregate): Promise<WhatsappSessionAggregate>;
  updateStatus(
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
  ): Promise<void>;
  softDeleteSession(sessionKey: string): Promise<void>;
}
