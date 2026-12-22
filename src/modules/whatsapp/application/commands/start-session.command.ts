import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import {
  IWhatsappGatewayPort,
  WHATSAPP_GATEWAY_PORT,
} from '../../domain/ports/whatsapp-gateway.port';

export class StartSessionCommand {
  constructor(
    public readonly sessionKey: string,
    public readonly webhookUrl: string | null = null,
  ) {}
}

@CommandHandler(StartSessionCommand)
export class StartSessionHandler implements ICommandHandler<StartSessionCommand, void> {
  constructor(
    @Inject(WHATSAPP_GATEWAY_PORT)
    private readonly whatsappGateway: IWhatsappGatewayPort,
  ) {}

  async execute(command: StartSessionCommand): Promise<void> {
    await this.whatsappGateway.startSession(command.sessionKey, command.webhookUrl);
  }
}
