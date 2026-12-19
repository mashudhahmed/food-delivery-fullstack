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
import { SUPPORTED_PAYMENT_METHODS } from './create-payment-intent.dto';

export class ConfirmPaymentDto {
  @ApiProperty({ type: [String], description: 'Order UUIDs covered by this payment' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  orderIds: string[];

  @ApiProperty({ example: 'pi_sandbox_123456' })
  @IsString()
  @MaxLength(120)
  intentId: string;

  @ApiProperty({ enum: SUPPORTED_PAYMENT_METHODS, example: 'card' })
  @IsString()
  @IsIn(SUPPORTED_PAYMENT_METHODS)
  paymentMethod: string;

  @ApiPropertyOptional({ example: '4111', description: 'Last 4 digits or wallet hint' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  accountHint?: string;
}
