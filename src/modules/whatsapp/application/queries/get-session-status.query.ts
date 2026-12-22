import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject, NotFoundException } from '@nestjs/common';
import {
  IWhatsappSessionRepositoryPort,
  WHATSAPP_SESSION_REPOSITORY,
} from '../../domain/ports/whatsapp-session.repository.port';
import { WhatsappSessionAggregate } from '../../domain/entities/whatsapp-session.entity';

export class GetSessionStatusQuery {
  constructor(public readonly sessionKey: string) {}
}

@QueryHandler(GetSessionStatusQuery)
export class GetSessionStatusHandler
  implements IQueryHandler<GetSessionStatusQuery, WhatsappSessionAggregate>
{
  constructor(
    @Inject(WHATSAPP_SESSION_REPOSITORY)
    private readonly sessionRepository: IWhatsappSessionRepositoryPort,
  ) {}

  async execute(query: GetSessionStatusQuery): Promise<WhatsappSessionAggregate> {
    const session = await this.sessionRepository.findBySessionKey(query.sessionKey);
    if (!session) {
      throw new NotFoundException(`WhatsApp session '${query.sessionKey}' not found.`);
    }
    return session;
  }
}
