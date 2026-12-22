import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SendMessageRequestDto {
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

  @ApiProperty({ example: 'Hola, tu pedido ha sido confirmado.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  text!: string;
}

export class BulkMessageItemDto {
  @ApiProperty({ example: '59170012345' })
  @IsString()
  @IsNotEmpty()
  toPhoneNumber!: string;

  @ApiProperty({ example: 'Recordatorio de cita mañana a las 10:00 AM.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  text!: string;
}

export class SendBulkMessagesRequestDto {
  @ApiProperty({ example: 'ventas-sucursal-01' })
  @IsString()
  @IsNotEmpty()
  sessionKey!: string;

  @ApiProperty({ type: [BulkMessageItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BulkMessageItemDto)
  messages!: BulkMessageItemDto[];
}
