import { AggregateRoot } from '@core/domain/aggregate-root.base';
import { SessionConnectionStatus } from '../value-objects/session-status.vo';

export interface WhatsappSessionProps {
  sessionKey: string;
  phoneNumber: string | null;
  pushName: string | null;
  connectionStatus: SessionConnectionStatus;
  qrCode: string | null;
  qrExpiresAt: Date | null;
  lastConnectedAt: Date | null;
  disconnectReason: string | null;
  webhookUrl: string | null;
  createdAt?: Date;
  updatedAt?: Date;
  state: number;
}

export class WhatsappSessionAggregate extends AggregateRoot<WhatsappSessionProps> {
  private constructor(props: WhatsappSessionProps, id?: number) {
    super(props, id);
  }

  public static create(
    sessionKey: string,
    webhookUrl: string | null = null,
    id?: number,
  ): WhatsappSessionAggregate {
    return new WhatsappSessionAggregate(
      {
        sessionKey,
        phoneNumber: null,
        pushName: null,
        connectionStatus: SessionConnectionStatus.CONNECTING,
        qrCode: null,
        qrExpiresAt: null,
        lastConnectedAt: null,
        disconnectReason: null,
        webhookUrl,
        state: 1,
      },
      id,
    );
  }

  public static reconstitute(props: WhatsappSessionProps, id: number): WhatsappSessionAggregate {
    return new WhatsappSessionAggregate(props, id);
  }

  get sessionKey(): string {
    return this.props.sessionKey;
  }

  get connectionStatus(): SessionConnectionStatus {
    return this.props.connectionStatus;
  }

  get qrCode(): string | null {
    return this.props.qrCode;
  }

  get phoneNumber(): string | null {
    return this.props.phoneNumber;
  }

  get pushName(): string | null {
    return this.props.pushName;
  }

  get webhookUrl(): string | null {
    return this.props.webhookUrl;
  }

  get state(): number {
    return this.props.state;
  }

  public updateQr(qrCodeBase64: string, ttlSeconds = 60): void {
    this.props.connectionStatus = SessionConnectionStatus.QR_READY;
    this.props.qrCode = qrCodeBase64;
    this.props.qrExpiresAt = new Date(Date.now() + ttlSeconds * 1000);
  }

  public markConnected(phoneNumber: string, pushName: string | null): void {
    this.props.connectionStatus = SessionConnectionStatus.CONNECTED;
    this.props.phoneNumber = phoneNumber;
    this.props.pushName = pushName;
    this.props.qrCode = null;
    this.props.qrExpiresAt = null;
    this.props.lastConnectedAt = new Date();
    this.props.disconnectReason = null;
  }

  public markDisconnected(reason: string, loggedOut = false): void {
    this.props.connectionStatus = loggedOut
      ? SessionConnectionStatus.LOGGED_OUT
      : SessionConnectionStatus.DISCONNECTED;
    this.props.qrCode = null;
    this.props.disconnectReason = reason;
  }
}
