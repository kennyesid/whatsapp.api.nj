import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';

export class StartSessionRequestDto {
  @ApiProperty({
    example: 'ventas-sucursal-01',
    description: 'Identificador único de la sesión/instancia de WhatsApp',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'sessionKey only allows alphanumeric characters, hyphens and underscores',
  })
  sessionKey!: string;

  @ApiPropertyOptional({
    example: 'https://api.midominio.com/webhooks/whatsapp',
    description: 'URL opcional para notificar eventos entrantes',
  })
  @IsOptional()
  @IsUrl()
  webhookUrl?: string;
}
