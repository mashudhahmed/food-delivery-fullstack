import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual, randomUUID } from 'crypto';
import { Order, PaymentStatus } from '../orders/entities/order.entity';
import { CreatePaymentIntentDto } from './dto/create-payment-intent.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';

export interface PaymentIntentResult {
  intentId: string;
  provider: 'sandbox' | 'sslcommerz' | 'stripe';
  paymentMethod: string;
  amount: number;
  currency: 'BDT';
  orderIds: string[];
  status: 'requires_confirmation' | 'succeeded';
}

export interface PaymentConfirmationResult {
  transactionId: string;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  amount: number;
  orderIds: string[];
  provider: 'sandbox' | 'sslcommerz' | 'stripe';
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly configService: ConfigService,
  ) {}

  private getActiveProvider(): 'sandbox' | 'sslcommerz' | 'stripe' {
    if (this.configService.get<string>('SSLC_STORE_ID')) return 'sslcommerz';
    if (this.configService.get<string>('STRIPE_SECRET_KEY')) return 'stripe';
    return 'sandbox';
  }

  private getWebhookSecret(): string {
    return (
      this.configService.get<string>('PAYMENT_WEBHOOK_SECRET') ||
      this.configService.get<string>('JWT_SECRET') ||
      'quickbite-sandbox-webhook-secret'
    );
  }

  private async loadOwnedOrders(userId: string, orderIds: string[]): Promise<Order[]> {
    const orders = await this.orderRepository.find({
      where: { id: In(orderIds) },
    });

    if (orders.length !== orderIds.length) {
      throw new NotFoundException('One or more orders were not found');
    }

    for (const order of orders) {
      if (order.customerId !== userId) {
        throw new ForbiddenException('You do not have permission to pay for this order');
      }
    }

    return orders;
  }

  async createIntent(
    userId: string,
    dto: CreatePaymentIntentDto,
  ): Promise<PaymentIntentResult> {
    const orders = await this.loadOwnedOrders(userId, dto.orderIds);

    const totalAmount = orders.reduce(
      (sum, o) => sum + Number(o.totalAmount || 0),
      0,
    );

    if (totalAmount <= 0) {
      throw new BadRequestException('Order total must be greater than zero');
    }

    const provider = this.getActiveProvider();
    const intentId = `pi_${provider}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

    this.logger.log(
      `Created ${provider} payment intent ${intentId} for ${orders.length} order(s) (BDT ${totalAmount})`,
    );

    return {
      intentId,
      provider,
      paymentMethod: dto.paymentMethod,
      amount: Math.round(totalAmount * 100) / 100,
      currency: 'BDT',
      orderIds: orders.map((o) => o.id),
      status: dto.paymentMethod === 'cash' ? 'succeeded' : 'requires_confirmation',
    };
  }

  async confirmPayment(
    userId: string,
    dto: ConfirmPaymentDto,
  ): Promise<PaymentConfirmationResult> {
    const orders = await this.loadOwnedOrders(userId, dto.orderIds);
    const provider = this.getActiveProvider();

    if (dto.paymentMethod === 'cash') {
      throw new BadRequestException('Cash on Delivery does not require online confirmation');
    }

    if (!dto.intentId?.startsWith('pi_')) {
      throw new BadRequestException('Invalid payment intent ID');
    }

    const totalAmount = orders.reduce(
      (sum, o) => sum + Number(o.totalAmount || 0),
      0,
    );

    const transactionId = `txn_${dto.paymentMethod}_${randomUUID().replace(/-/g, '').slice(0, 14).toUpperCase()}`;

    await this.orderRepository.update(
      { id: In(orders.map((o) => o.id)) },
      {
        paymentMethod: dto.paymentMethod,
        paymentStatus: PaymentStatus.PAID,
        paymentTransactionId: transactionId,
      },
    );

    this.logger.log(
      `Confirmed payment ${transactionId} via ${provider} (${dto.paymentMethod}) for orders [${orders.map((o) => o.id).join(', ')}]`,
    );

    return {
      transactionId,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: dto.paymentMethod,
      amount: Math.round(totalAmount * 100) / 100,
      orderIds: orders.map((o) => o.id),
      provider,
    };
  }

  signWebhookPayload(payload: Record<string, any>): string {
    return createHmac('sha256', this.getWebhookSecret())
      .update(JSON.stringify(payload))
      .digest('hex');
  }

  async handleWebhook(
    payload: {
      orderIds: string[];
      transactionId: string;
      status: 'paid' | 'failed';
      paymentMethod?: string;
    },
    signature?: string,
  ): Promise<{ received: true; updatedOrders: number; paymentStatus: PaymentStatus }> {
    if (!signature) {
      throw new UnauthorizedException('Missing webhook signature');
    }

    const expected = this.signWebhookPayload(payload);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    if (!Array.isArray(payload.orderIds) || payload.orderIds.length === 0) {
      throw new BadRequestException('orderIds must be a non-empty array');
    }

    const nextStatus =
      payload.status === 'paid' ? PaymentStatus.PAID : PaymentStatus.FAILED;

    const updatePayload: Partial<Order> = {
      paymentStatus: nextStatus,
      paymentTransactionId: payload.transactionId || null,
    };
    if (payload.paymentMethod) {
      updatePayload.paymentMethod = payload.paymentMethod;
    }

    const result = await this.orderRepository.update(
      { id: In(payload.orderIds) },
      updatePayload,
    );

    return {
      received: true,
      updatedOrders: result.affected || 0,
      paymentStatus: nextStatus,
    };
  }
}
