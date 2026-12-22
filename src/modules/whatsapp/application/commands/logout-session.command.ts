import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import {
  IWhatsappGatewayPort,
  WHATSAPP_GATEWAY_PORT,
} from '../../domain/ports/whatsapp-gateway.port';

export class LogoutSessionCommand {
  constructor(public readonly sessionKey: string) {}
}

@CommandHandler(LogoutSessionCommand)
export class LogoutSessionHandler implements ICommandHandler<LogoutSessionCommand, void> {
  constructor(
    @Inject(WHATSAPP_GATEWAY_PORT)
    private readonly whatsappGateway: IWhatsappGatewayPort,
  ) {}

  async execute(command: LogoutSessionCommand): Promise<void> {
    await this.whatsappGateway.logoutSession(command.sessionKey);
  }
}
