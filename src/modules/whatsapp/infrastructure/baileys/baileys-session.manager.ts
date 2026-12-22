import {
  Injectable,
  Inject,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";

import { ConfigService } from "@nestjs/config";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import * as QRCode from "qrcode";
import pino from "pino";
import { v4 as uuidv4 } from "uuid";

import { SupabaseService } from "@shared/database/supabase/supabase.service";
// ROJO COMMENT REDIS
// import { RedisService } from "@shared/cache/redis/redis.service";
import {
  IWhatsappGatewayPort,
  SendDocumentMessagePayload,
  SendMessageResult,
  SendTextMessagePayload,
} from "../../domain/ports/whatsapp-gateway.port";
import {
  IWhatsappSessionRepositoryPort,
  WHATSAPP_SESSION_REPOSITORY,
} from "../../domain/ports/whatsapp-session.repository.port";
import {
  IWhatsappMessageRepositoryPort,
  WHATSAPP_MESSAGE_REPOSITORY,
} from "../../domain/ports/whatsapp-message.repository.port";
import { WhatsappSessionAggregate } from "../../domain/entities/whatsapp-session.entity";
import { SessionConnectionStatus } from "../../domain/value-objects/session-status.vo";
import { PhoneNumberVO } from "../../domain/value-objects/phone-number.vo";
import { SupabaseAuthStateAdapter } from "./supabase-auth-state.adapter";

interface ActiveSocketEntry {
  socket: WASocket;
  lockToken: string;
  reconnectAttempts: number;
  clearAuthData: () => Promise<void>;
}

@Injectable()
export class BaileysSessionManager
  implements IWhatsappGatewayPort, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(BaileysSessionManager.name);
  private readonly sessions = new Map<string, ActiveSocketEntry>();
  private readonly baileysLogger = pino({ level: "silent" });
  private isShuttingDown = false;

  constructor(
    private readonly supabaseService: SupabaseService,
    // ROJO COMMENT REDIS
    // private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    @Inject(WHATSAPP_SESSION_REPOSITORY)
    private readonly sessionRepository: IWhatsappSessionRepositoryPort,
    @Inject(WHATSAPP_MESSAGE_REPOSITORY)
    private readonly messageRepository: IWhatsappMessageRepositoryPort,
  ) {}

  async onModuleInit(): Promise<void> {
    // Restaurar sesiones que estaban CONNECTED antes de un reinicio del servicio
    try {
      const activeSessions =
        await this.sessionRepository.findAllActiveConnected();
      this.logger.log(
        `Restoring ${activeSessions.length} active WhatsApp sessions from Supabase...`,
      );
      for (const session of activeSessions) {
        await this.startSession(session.sessionKey, session.webhookUrl).catch(
          (err) =>
            this.logger.error(
              `Failed to auto-restore session ${session.sessionKey}`,
              err,
            ),
        );
      }
    } catch (error) {
      this.logger.warn(
        "Could not auto-restore sessions on startup (verify Supabase schema)",
        error,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    this.logger.log(
      "Graceful shutdown: closing active Baileys sockets without logging out...",
    );

    for (const [sessionKey, entry] of this.sessions.entries()) {
      try {
        entry.socket.end(undefined);
        // ROJO COMMENT REDIS
        // await this.redisService.releaseLock(
        //   `whatsapp:lock:session:${sessionKey}`,
        //   entry.lockToken,
        // );
      } catch (err) {
        this.logger.error(`Error closing socket for ${sessionKey}`, err);
      }
    }
    this.sessions.clear();
  }

  isSessionConnected(sessionKey: string): boolean {
    const entry = this.sessions.get(sessionKey);
    return Boolean(entry?.socket?.user);
  }

  async startSession(
    sessionKey: string,
    webhookUrl: string | null = null,
  ): Promise<void> {
    console.log("REVIEW SESSION: ", JSON.stringify(this.sessions));
    if (this.sessions.has(sessionKey)) {
      throw new ConflictException(
        `Session '${sessionKey}' is already active in this worker.`,
      );
    }

    // ROJO COMMENT REDIS
    // const lockKey = `whatsapp:lock:session:${sessionKey}`;
    // const lockToken = await this.redisService.acquireLock(lockKey, 30000);
    // console.log("REVIEW lockToken: ", JSON.stringify(lockToken));
    // if (!lockToken) {
    //   throw new ConflictException(
    //     `Session '${sessionKey}' is locked by another replica/instance.`,
    //   );
    // }
    const lockToken = "local";

    try {
      // Registrar o actualizar metadata de la sesión en Supabase
      const aggregate = WhatsappSessionAggregate.create(sessionKey, webhookUrl);
      console.log("REVIEW aggregate: ", JSON.stringify(aggregate));
      await this.sessionRepository.upsertSession(aggregate);
      await this.initializeSocket(sessionKey, lockToken, 0);
    } catch (error) {
      // ROJO COMMENT REDIS
      // await this.redisService.releaseLock(lockKey, lockToken);
      throw error;
    }
  }

  private async initializeSocket(
    sessionKey: string,
    lockToken: string,
    reconnectAttempts: number,
  ): Promise<void> {
    const { state, saveCreds, clearAuthData } =
      await SupabaseAuthStateAdapter.create(this.supabaseService, sessionKey);

    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
      version,
      logger: this.baileysLogger,
      printQRInTerminal: false,
      defaultQueryTimeoutMs: 60_000,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, this.baileysLogger),
      },
      browser: Browsers.macOS("Desktop"),
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    this.sessions.set(sessionKey, {
      socket,
      lockToken,
      reconnectAttempts,
      clearAuthData,
    });

    // Evento 1: Actualización de credenciales criptográficas -> Guardar en Supabase
    socket.ev.on("creds.update", async () => {
      await saveCreds();
    });

    // Evento 2: Ciclo de vida de la conexión (QR, Connected, Reconnect, LoggedOut)
    socket.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        const qrBase64 = await QRCode.toDataURL(qr);
        await this.sessionRepository.updateStatus(
          sessionKey,
          SessionConnectionStatus.QR_READY,
          {
            qrCode: qrBase64,
            qrExpiresAt: new Date(Date.now() + 60_000),
          },
        );
        this.logger.log(
          `[${sessionKey}] New QR code generated and saved to Supabase`,
        );
      }

      if (connection === "open") {
        const currentEntry = this.sessions.get(sessionKey);
        if (currentEntry) currentEntry.reconnectAttempts = 0;

        const rawJid = socket.user?.id ?? "";
        const phoneNumber = rawJid.split(":")[0]?.split("@")[0] ?? null;
        const pushName = socket.user?.name ?? null;

        await this.sessionRepository.updateStatus(
          sessionKey,
          SessionConnectionStatus.CONNECTED,
          {
            phoneNumber,
            pushName,
            qrCode: null,
            qrExpiresAt: null,
            lastConnectedAt: new Date(),
            disconnectReason: null,
          },
        );

        this.logger.log(
          `[${sessionKey}] Connected successfully as ${phoneNumber} (${pushName})`,
        );
      }

      if (connection === "close") {
        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
        const reasonText =
          DisconnectReason[statusCode as number] ?? `Code ${statusCode}`;
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;

        this.sessions.delete(sessionKey);

        if (this.isShuttingDown) {
          return;
        }

        if (isLoggedOut) {
          this.logger.warn(
            `[${sessionKey}] Session logged out from WhatsApp device. Cleaning auth.`,
          );
          await clearAuthData();
          await this.sessionRepository.updateStatus(
            sessionKey,
            SessionConnectionStatus.LOGGED_OUT,
            {
              qrCode: null,
              disconnectReason: "LOGGED_OUT",
            },
          );
          // ROJO COMMENT REDIS
          // await this.redisService.releaseLock(
          //   `whatsapp:lock:session:${sessionKey}`,
          //   lockToken,
          // );
          return;
        }

        // Reconexión con Backoff Exponencial
        const maxAttempts = this.configService.get<number>(
          "BAILEYS_MAX_RECONNECT_ATTEMPTS",
          10,
        );
        const nextAttempt = reconnectAttempts + 1;

        if (nextAttempt <= maxAttempts) {
          const delayMs = Math.min(1000 * Math.pow(2, nextAttempt), 30000);
          this.logger.warn(
            `[${sessionKey}] Disconnected (${reasonText}). Reconnecting attempt ${nextAttempt}/${maxAttempts} in ${delayMs}ms...`,
          );

          await this.sessionRepository.updateStatus(
            sessionKey,
            SessionConnectionStatus.DISCONNECTED,
            { disconnectReason: reasonText },
          );

          setTimeout(() => {
            if (!this.isShuttingDown) {
              this.initializeSocket(sessionKey, lockToken, nextAttempt).catch(
                (err) =>
                  this.logger.error(`[${sessionKey}] Reconnect failed`, err),
              );
            }
          }, delayMs);
        } else {
          this.logger.error(`[${sessionKey}] Max reconnect attempts reached.`);
          await this.sessionRepository.updateStatus(
            sessionKey,
            SessionConnectionStatus.DISCONNECTED,
            { disconnectReason: `MAX_RETRIES_EXCEEDED: ${reasonText}` },
          );
          // ROJO COMMENT REDIS
          // await this.redisService.releaseLock(
          //   `whatsapp:lock:session:${sessionKey}`,
          //   lockToken,
          // );
        }
      }
    });

    // Evento 3: Recepción de mensajes entrantes -> Persistir en Supabase
    socket.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;

      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const remoteJid = msg.key.remoteJid ?? "unknown";
        const textContent =
          msg.message.conversation ??
          msg.message.extendedTextMessage?.text ??
          msg.message.imageMessage?.caption ??
          "[MEDIA_OR_UNSUPPORTED_MESSAGE]";

        await this.messageRepository.saveMessage({
          messageUid: msg.key.id ?? uuidv4(),
          sessionKey,
          remoteJid,
          direction: "INBOUND",
          messageType: "TEXT",
          content: textContent,
          deliveryStatus: "RECEIVED",
          rawPayload: msg as unknown as Record<string, unknown>,
        });
      }
    });
  }

  async logoutSession(sessionKey: string): Promise<void> {
    const entry = this.sessions.get(sessionKey);
    if (entry) {
      try {
        await entry.socket.logout();
      } catch {
        entry.socket.end(undefined);
      }
      await entry.clearAuthData();
      // ROJO COMMENT REDIS
      // await this.redisService.releaseLock(
      //   `whatsapp:lock:session:${sessionKey}`,
      //   entry.lockToken,
      // );
      this.sessions.delete(sessionKey);
    }

    await this.sessionRepository.updateStatus(
      sessionKey,
      SessionConnectionStatus.LOGGED_OUT,
      {
        qrCode: null,
        disconnectReason: "MANUAL_LOGOUT",
      },
    );
    await this.sessionRepository.softDeleteSession(sessionKey);
  }

  async sendTextMessage(
    payload: SendTextMessagePayload,
  ): Promise<SendMessageResult> {
    const entry = this.sessions.get(payload.sessionKey);
    if (!entry) {
      throw new NotFoundException(
        `Session '${payload.sessionKey}' is not active on this node.`,
      );
    }

    if (!entry.socket.user) {
      throw new BadRequestException(
        `Session '${payload.sessionKey}' is not yet authenticated.`,
      );
    }

    const phoneVo = PhoneNumberVO.create(payload.toPhoneNumber);
    const targetJid = phoneVo.toJid();

    try {
      const sentMsg = await entry.socket.sendMessage(targetJid, {
        text: payload.text,
      });
      const messageUid = sentMsg?.key?.id ?? uuidv4();

      await this.messageRepository.saveMessage({
        messageUid,
        sessionKey: payload.sessionKey,
        remoteJid: targetJid,
        direction: "OUTBOUND",
        messageType: "TEXT",
        content: payload.text,
        deliveryStatus: "SENT",
        rawPayload: sentMsg as unknown as Record<string, unknown>,
      });

      return {
        messageUid,
        remoteJid: targetJid,
        status: "SENT",
      };
    } catch (error) {
      this.logger.error(
        `[${payload.sessionKey}] Failed sending message to ${targetJid}`,
        error,
      );
      throw new BadRequestException(
        `WhatsApp rejected the message: ${(error as Error).message}`,
      );
    }
  }

  async sendDocumentMessage(
    payload: SendDocumentMessagePayload,
  ): Promise<SendMessageResult> {
    const entry = this.sessions.get(payload.sessionKey);
    if (!entry) {
      throw new NotFoundException(
        `Session '${payload.sessionKey}' is not active on this node.`,
      );
    }

    if (!entry.socket.user) {
      throw new BadRequestException(
        `Session '${payload.sessionKey}' is not yet authenticated.`,
      );
    }

    // Acepta base64 puro o un Data URL ("data:application/pdf;base64,....")
    const commaIndex = payload.documentBase64.indexOf(",");
    const rawBase64 =
      commaIndex >= 0
        ? payload.documentBase64.slice(commaIndex + 1)
        : payload.documentBase64;

    const documentBuffer = Buffer.from(rawBase64, "base64");
    if (documentBuffer.length === 0) {
      throw new BadRequestException(
        "The provided documentBase64 is empty or not valid base64.",
      );
    }

    const phoneVo = PhoneNumberVO.create(payload.toPhoneNumber);
    const targetJid = phoneVo.toJid();

    try {
      const sentMsg = await entry.socket.sendMessage(targetJid, {
        document: documentBuffer,
        mimetype: payload.mimetype ?? "application/pdf",
        fileName: payload.fileName,
        caption: payload.caption,
      });
      const messageUid = sentMsg?.key?.id ?? uuidv4();

      await this.messageRepository.saveMessage({
        messageUid,
        sessionKey: payload.sessionKey,
        remoteJid: targetJid,
        direction: "OUTBOUND",
        messageType: "DOCUMENT",
        content: payload.caption ?? payload.fileName,
        mediaUrl: payload.fileName,
        deliveryStatus: "SENT",
        rawPayload: sentMsg as unknown as Record<string, unknown>,
      });

      return {
        messageUid,
        remoteJid: targetJid,
        status: "SENT",
      };
    } catch (error) {
      this.logger.error(
        `[${payload.sessionKey}] Failed sending document to ${targetJid}`,
        error,
      );
      throw new BadRequestException(
        `WhatsApp rejected the document: ${(error as Error).message}`,
      );
    }
  }

  // async sendTextMessage(
  //   payload: SendTextMessagePayload
  // ): Promise<SendMessageResult> {
  //   const entry = this.sessions.get(payload.sessionKey);
  //   if (!entry) {
  //     throw new NotFoundException(
  //       `Session '${payload.sessionKey}' is not active on this node.`
  //     );
  //   }

  //   if (!entry.socket.user) {
  //     throw new BadRequestException(
  //       `Session '${payload.sessionKey}' is not yet authenticated.`
  //     );
  //   }

  //   const phoneVo = PhoneNumberVO.create(payload.toPhoneNumber);
  //   const jid = phoneVo.toJid();

  //   // Verificar existencia en WhatsApp
  //   const results = await entry.socket.onWhatsApp(jid);
  //   const exists = results?.[0];
  //   if (!exists?.exists) {
  //     throw new BadRequestException(
  //       `Phone number ${payload.toPhoneNumber} is not on WhatsApp.`
  //     );
  //   }

  //   const sentMsg = await entry.socket.sendMessage(exists.jid, {
  //     text: payload.text,
  //   });
  //   const messageUid = sentMsg?.key?.id ?? uuidv4();

  //   await this.messageRepository.saveMessage({
  //     messageUid,
  //     sessionKey: payload.sessionKey,
  //     remoteJid: exists.jid,
  //     direction: "OUTBOUND",
  //     messageType: "TEXT",
  //     content: payload.text,
  //     deliveryStatus: "SENT",
  //     rawPayload: sentMsg as unknown as Record<string, unknown>,
  //   });

  //   return {
  //     messageUid,
  //     remoteJid: exists.jid,
  //     status: "SENT",
  //   };
  // }
}
