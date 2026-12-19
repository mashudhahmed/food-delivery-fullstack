import {
  IsArray,
  IsUUID,
  ArrayMinSize,
  IsString,
  IsIn,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const SUPPORTED_PAYMENT_METHODS = [
  'cash',
  'card',
  'mfs',
  'bkash',
  'nagad',
  'rocket',
  'upay',
] as const;

export class CreatePaymentIntentDto {
  @ApiProperty({ type: [String], description: 'One or more order UUIDs from checkout' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  orderIds: string[];

  @ApiProperty({ enum: SUPPORTED_PAYMENT_METHODS, example: 'bkash' })
  @IsString()
  @IsIn(SUPPORTED_PAYMENT_METHODS)
  paymentMethod: string;

  @ApiPropertyOptional({ example: '01712345678', description: 'MFS wallet number or masked card info' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  accountHint?: string;
}
