import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SendDocumentRequestDto {
  @ApiProperty({ example: 'ventas-sucursal-01' })
  @IsString()
  @IsNotEmpty()
  sessionKey!: string;

  @ApiProperty({
    example: '59170012345',
    description: 'Número de teléfono en formato internacional sin + (código país + número)',
  })
  @IsString()
  @IsNotEmpty()
  toPhoneNumber!: string;

  @ApiProperty({
    example: 'Q29udGVuaWRvIGRlbCBQREYgZW4gYmFzZTY0...',
    description:
      'Contenido del documento codificado en base64 (puede incluir el prefijo "data:application/pdf;base64,")',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(15_000_000)
  documentBase64!: string;

  @ApiProperty({
    example: 'factura-2026-001.pdf',
    description: 'Nombre con el que se mostrará el archivo en WhatsApp',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @ApiPropertyOptional({
    example: 'Adjuntamos la factura de su pedido.',
    description: 'Texto opcional que acompaña al documento',
  })
  @IsString()
  @IsOptional()
  @MaxLength(1024)
  caption?: string;

  @ApiPropertyOptional({
    example: 'application/pdf',
    description: 'Tipo MIME del documento (por defecto application/pdf)',
  })
  @IsString()
  @IsOptional()
  @MaxLength(120)
  mimetype?: string;
}
