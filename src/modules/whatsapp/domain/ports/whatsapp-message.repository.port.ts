export const WHATSAPP_MESSAGE_REPOSITORY = Symbol('WHATSAPP_MESSAGE_REPOSITORY');

export interface SaveWhatsappMessageInput {
  messageUid: string;
  sessionKey: string;
  remoteJid: string;
  direction: 'INBOUND' | 'OUTBOUND';
  messageType: string;
  content: string;
  mediaUrl?: string | null;
  deliveryStatus: string;
  rawPayload?: Record<string, unknown> | null;
}

export interface IWhatsappMessageRepositoryPort {
  saveMessage(input: SaveWhatsappMessageInput): Promise<void>;
  updateDeliveryStatus(messageUid: string, status: string): Promise<void>;
}
