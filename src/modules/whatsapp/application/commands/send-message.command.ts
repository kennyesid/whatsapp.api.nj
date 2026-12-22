import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import {
  IWhatsappGatewayPort,
  SendMessageResult,
  WHATSAPP_GATEWAY_PORT,
} from '../../domain/ports/whatsapp-gateway.port';

export class SendMessageCommand {
  constructor(
    public readonly sessionKey: string,
    public readonly toPhoneNumber: string,
    public readonly text: string,
  ) {}
}

@CommandHandler(SendMessageCommand)
export class SendMessageHandler implements ICommandHandler<SendMessageCommand, SendMessageResult> {
  constructor(
    @Inject(WHATSAPP_GATEWAY_PORT)
    private readonly whatsappGateway: IWhatsappGatewayPort,
  ) {}

  async execute(command: SendMessageCommand): Promise<SendMessageResult> {
    return this.whatsappGateway.sendTextMessage({
      sessionKey: command.sessionKey,
      toPhoneNumber: command.toPhoneNumber,
      text: command.text,
    });
  }
}
