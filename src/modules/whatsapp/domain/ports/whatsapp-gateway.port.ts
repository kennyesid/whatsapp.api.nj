export const WHATSAPP_GATEWAY_PORT = Symbol('WHATSAPP_GATEWAY_PORT');

export interface SendTextMessagePayload {
  sessionKey: string;
  toPhoneNumber: string;
  text: string;
}

export interface SendDocumentMessagePayload {
  sessionKey: string;
  toPhoneNumber: string;
  documentBase64: string;
  fileName: string;
  caption?: string;
  mimetype?: string;
}

export interface SendMessageResult {
  messageUid: string;
  remoteJid: string;
  status: string;
}

export interface IWhatsappGatewayPort {
  startSession(sessionKey: string, webhookUrl?: string | null): Promise<void>;
  logoutSession(sessionKey: string): Promise<void>;
  sendTextMessage(payload: SendTextMessagePayload): Promise<SendMessageResult>;
  sendDocumentMessage(payload: SendDocumentMessagePayload): Promise<SendMessageResult>;
  isSessionConnected(sessionKey: string): boolean;
}
