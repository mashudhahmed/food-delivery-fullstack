import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { PaymentsService } from './payments.service';
import { Order, PaymentStatus } from '../orders/entities/order.entity';

describe('PaymentsService', () => {
  let service: PaymentsService;

  const mockOrderRepo = {
    find: jest.fn(),
    update: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'PAYMENT_WEBHOOK_SECRET') return 'test-webhook-secret';
      return undefined;
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Order), useValue: mockOrderRepo },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  it('creates a sandbox payment intent summing multi-restaurant orders', async () => {
    mockOrderRepo.find.mockResolvedValue([
      { id: 'o-1', customerId: 'u-1', totalAmount: 350 },
      { id: 'o-2', customerId: 'u-1', totalAmount: 220 },
    ]);

    const res = await service.createIntent('u-1', {
      orderIds: ['o-1', 'o-2'],
      paymentMethod: 'bkash',
    });

    expect(res.provider).toBe('sandbox');
    expect(res.amount).toBe(570);
    expect(res.currency).toBe('BDT');
    expect(res.status).toBe('requires_confirmation');
    expect(res.intentId).toMatch(/^pi_sandbox_/);
  });

  it('throws NotFoundException if any order does not exist', async () => {
    mockOrderRepo.find.mockResolvedValue([{ id: 'o-1', customerId: 'u-1', totalAmount: 100 }]);
    await expect(
      service.createIntent('u-1', { orderIds: ['o-1', 'o-missing'], paymentMethod: 'card' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException if customer does not own the order', async () => {
    mockOrderRepo.find.mockResolvedValue([{ id: 'o-1', customerId: 'other-user', totalAmount: 100 }]);
    await expect(
      service.createIntent('u-1', { orderIds: ['o-1'], paymentMethod: 'nagad' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('confirms online payment and updates orders to PAID', async () => {
    mockOrderRepo.find.mockResolvedValue([{ id: 'o-1', customerId: 'u-1', totalAmount: 450 }]);
    mockOrderRepo.update.mockResolvedValue({ affected: 1 });

    const res = await service.confirmPayment('u-1', {
      orderIds: ['o-1'],
      intentId: 'pi_sandbox_abc123',
      paymentMethod: 'nagad',
    });

    expect(res.paymentStatus).toBe(PaymentStatus.PAID);
    expect(res.transactionId).toMatch(/^txn_nagad_/);
    expect(mockOrderRepo.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        paymentMethod: 'nagad',
        paymentStatus: PaymentStatus.PAID,
        paymentTransactionId: res.transactionId,
      }),
    );
  });

  it('rejects cash confirmation or malformed intent IDs', async () => {
    mockOrderRepo.find.mockResolvedValue([{ id: 'o-1', customerId: 'u-1', totalAmount: 450 }]);

    await expect(
      service.confirmPayment('u-1', {
        orderIds: ['o-1'],
        intentId: 'pi_sandbox_1',
        paymentMethod: 'cash',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.confirmPayment('u-1', {
        orderIds: ['o-1'],
        intentId: 'invalid_id',
        paymentMethod: 'card',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('verifies HMAC webhook signature and updates order payment status', async () => {
    const payload = {
      orderIds: ['o-1'],
      transactionId: 'txn_bkash_999',
      status: 'paid' as const,
      paymentMethod: 'bkash',
    };
    const sig = service.signWebhookPayload(payload);
    mockOrderRepo.update.mockResolvedValue({ affected: 1 });

    const res = await service.handleWebhook(payload, sig);
    expect(res).toEqual({
      received: true,
      updatedOrders: 1,
      paymentStatus: PaymentStatus.PAID,
    });
  });

  it('rejects webhook calls with missing or invalid signature', async () => {
    const payload = { orderIds: ['o-1'], transactionId: 't-1', status: 'paid' as const };
    await expect(service.handleWebhook(payload)).rejects.toThrow(UnauthorizedException);
    await expect(service.handleWebhook(payload, 'bad-signature')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
