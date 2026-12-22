import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { StartSessionRequestDto } from "../dtos/start-session.dto";
import { StartSessionCommand } from "../../../application/commands/start-session.command";
import { LogoutSessionCommand } from "../../../application/commands/logout-session.command";
import { GetSessionStatusQuery } from "../../../application/queries/get-session-status.query";
import { WhatsappSessionAggregate } from "../../../domain/entities/whatsapp-session.entity";

@ApiTags("WhatsApp Sessions (v1)")
@Controller("v1/whatsapp/sessions")
export class WhatsappSessionsV1Controller {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Inicia una instancia de WhatsApp y genera QR en Supabase",
  })
  @ApiResponse({
    status: 202,
    description: "Sesión inicializada. Consultar estado/QR vía GET.",
  })
  async startSession(@Body() dto: StartSessionRequestDto) {
    await this.commandBus.execute(
      new StartSessionCommand(dto.sessionKey, dto.webhookUrl ?? null),
    );
    return {
      sessionKey: dto.sessionKey,
      message:
        "Session initialization started. Poll GET /v1/whatsapp/sessions/:sessionKey for QR.",
    };
  }

  @Get(":sessionKey")
  @ApiOperation({
    summary: "Obtiene el estado actual y el código QR en Base64 de la sesión",
  })
  async getSessionStatus(@Param("sessionKey") sessionKey: string) {
    const session: WhatsappSessionAggregate = await this.queryBus.execute(
      new GetSessionStatusQuery(sessionKey),
    );
    return {
      id: session.id,
      sessionKey: session.sessionKey,
      phoneNumber: session.phoneNumber,
      pushName: session.pushName,
      connectionStatus: session.connectionStatus,
      qrCode: session.qrCode,
      state: session.state,
    };
  }

  @Delete(":sessionKey")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Cierra sesión de WhatsApp y elimina credenciales en Supabase",
  })
  async logoutSession(@Param("sessionKey") sessionKey: string) {
    await this.commandBus.execute(new LogoutSessionCommand(sessionKey));
    return {
      sessionKey,
      status: "LOGGED_OUT",
    };
  }
}
