import {
  Controller,
  Post,
  Body,
  Headers,
  Request,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PaymentsService } from './payments.service';
import { CreatePaymentIntentDto } from './dto/create-payment-intent.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('intent')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a payment intent for one or more orders' })
  @ApiResponse({ status: 201, description: 'Payment intent created' })
  async createIntent(@Request() req, @Body() dto: CreatePaymentIntentDto) {
    return this.paymentsService.createIntent(req.user.id, dto);
  }

  @Post('confirm')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm and verify an online payment' })
  @ApiResponse({ status: 200, description: 'Payment verified and recorded' })
  async confirmPayment(@Request() req, @Body() dto: ConfirmPaymentDto) {
    return this.paymentsService.confirmPayment(req.user.id, dto);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Signed payment gateway webhook callback' })
  @ApiResponse({ status: 200, description: 'Webhook processed' })
  async webhook(
    @Body()
    payload: {
      orderIds: string[];
      transactionId: string;
      status: 'paid' | 'failed';
      paymentMethod?: string;
    },
    @Headers('x-payment-signature') signature?: string,
  ) {
    return this.paymentsService.handleWebhook(payload, signature);
  }
}
