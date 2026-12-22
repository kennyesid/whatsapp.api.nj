import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import {
  IWhatsappGatewayPort,
  SendMessageResult,
  WHATSAPP_GATEWAY_PORT,
} from '../../domain/ports/whatsapp-gateway.port';

export class SendDocumentCommand {
  constructor(
    public readonly sessionKey: string,
    public readonly toPhoneNumber: string,
    public readonly documentBase64: string,
    public readonly fileName: string,
    public readonly caption?: string,
    public readonly mimetype?: string,
  ) {}
}

@CommandHandler(SendDocumentCommand)
export class SendDocumentHandler
  implements ICommandHandler<SendDocumentCommand, SendMessageResult>
{
  constructor(
    @Inject(WHATSAPP_GATEWAY_PORT)
    private readonly whatsappGateway: IWhatsappGatewayPort,
  ) {}

  async execute(command: SendDocumentCommand): Promise<SendMessageResult> {
    return this.whatsappGateway.sendDocumentMessage({
      sessionKey: command.sessionKey,
      toPhoneNumber: command.toPhoneNumber,
      documentBase64: command.documentBase64,
      fileName: command.fileName,
      caption: command.caption,
      mimetype: command.mimetype,
    });
  }
}
