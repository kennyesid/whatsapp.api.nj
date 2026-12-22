import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  // ROJO COMMENT REDIS
  // SendBulkMessagesRequestDto,
  SendMessageRequestDto,
} from '../dtos/send-message.dto';
import { SendDocumentRequestDto } from '../dtos/send-document.dto';
import { SendMessageCommand } from '../../../application/commands/send-message.command';
import { SendDocumentCommand } from '../../../application/commands/send-document.command';
// ROJO COMMENT REDIS
// import { RabbitMqService } from '@shared/messaging/rabbitmq/rabbitmq.service';

@ApiTags('WhatsApp Messages (v1)')
@Controller('v1/whatsapp/messages')
export class WhatsappMessagesV1Controller {
  constructor(
    private readonly commandBus: CommandBus,
    // ROJO COMMENT REDIS
    // private readonly rabbitMqService: RabbitMqService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Envía un mensaje de texto directo de forma síncrona' })
  @ApiResponse({ status: 201, description: 'Mensaje enviado y registrado en Supabase' })
  async sendMessage(@Body() dto: SendMessageRequestDto) {
    return this.commandBus.execute(
      new SendMessageCommand(dto.sessionKey, dto.toPhoneNumber, dto.text),
    );
  }

  @Post('doc')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Envía un documento (PDF) en base64 de forma síncrona',
  })
  @ApiResponse({ status: 201, description: 'Documento enviado y registrado en Supabase' })
  async sendDocument(@Body() dto: SendDocumentRequestDto) {
    return this.commandBus.execute(
      new SendDocumentCommand(
        dto.sessionKey,
        dto.toPhoneNumber,
        dto.documentBase64,
        dto.fileName,
        dto.caption,
        dto.mimetype,
      ),
    );
  }

  // ROJO COMMENT REDIS
  // @Post('bulk')
  // @HttpCode(HttpStatus.ACCEPTED)
  // @ApiOperation({
  //   summary: 'Encola mensajes masivos en RabbitMQ con Publisher Confirms y Rate Limiting',
  // })
  // async sendBulkMessages(@Body() dto: SendBulkMessagesRequestDto) {
  //   const queuedIds: string[] = [];
  //
  //   for (const item of dto.messages) {
  //     const msgId = await this.rabbitMqService.publishOutboundMessage({
  //       sessionKey: dto.sessionKey,
  //       toPhoneNumber: item.toPhoneNumber,
  //       text: item.text,
  //     });
  //     queuedIds.push(msgId);
  //   }
  //
  //   return {
  //     queuedCount: queuedIds.length,
  //     messageIds: queuedIds,
  //   };
  // }
}
