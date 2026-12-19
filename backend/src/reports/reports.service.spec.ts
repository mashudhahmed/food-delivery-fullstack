jest.mock('pdfkit', () => {
  return jest.fn().mockImplementation(() => {
    const listeners: Record<string, Function[]> = {};
    const chain: any = {
      page: { width: 595, height: 842 },
      on: (ev: string, fn: Function) => {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
        return chain;
      },
      image: () => chain,
      font: () => chain,
      fontSize: () => chain,
      fillColor: () => chain,
      text: () => chain,
      moveTo: () => chain,
      lineTo: () => chain,
      strokeColor: () => chain,
      lineWidth: () => chain,
      stroke: () => chain,
      roundedRect: () => chain,
      fillAndStroke: () => chain,
      rect: () => chain,
      fill: () => chain,
      addPage: () => chain,
      end: () => {
        const chunk = Buffer.from('%PDF-1.4\n' + '0'.repeat(1200));
        (listeners['data'] || []).forEach((fn) => fn(chunk));
        (listeners['end'] || []).forEach((fn) => fn());
      },
    };
    return chain;
  });
});

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ReportFormatterService } from './report-formatter.service';
import { ReportsService, RequestUser } from './reports.service';
import { UserRole } from '../users/entities/user.entity';
import { Order, OrderStatus, PaymentStatus } from '../orders/entities/order.entity';

function createMockQueryBuilder(results: any[] = [], rawResults: any[] = []) {
  const qb: any = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(results),
    getRawMany: jest.fn().mockResolvedValue(rawResults),
  };
  return qb;
}

describe('ReportsService & ReportFormatterService', () => {
  let formatter: ReportFormatterService;
  let service: ReportsService;
  let orderRepo: any;
  let orderItemRepo: any;
  let restaurantRepo: any;
  let userRepo: any;
  let menuItemRepo: any;

  const adminUser: RequestUser = {
    id: 'admin-1',
    email: 'admin@quickbite.com',
    fullName: 'Admin User',
    role: UserRole.ADMIN,
  };

  const ownerUser: RequestUser = {
    id: 'owner-1',
    email: 'owner@quickbite.com',
    fullName: 'Owner User',
    role: UserRole.OWNER,
  };

  const customerUser: RequestUser = {
    id: 'cust-1',
    email: 'customer@quickbite.com',
    fullName: 'Customer User',
    role: UserRole.CUSTOMER,
  };

  beforeEach(() => {
    formatter = new ReportFormatterService();
    orderRepo = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
    };
    orderItemRepo = {
      createQueryBuilder: jest.fn(),
    };
    restaurantRepo = {
      createQueryBuilder: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
    };
    userRepo = {
      createQueryBuilder: jest.fn(),
    };
    menuItemRepo = {};

    service = new ReportsService(
      orderRepo,
      orderItemRepo,
      restaurantRepo,
      userRepo,
      menuItemRepo,
      formatter,
    );
  });

  describe('ReportFormatterService', () => {
    it('generates UTF-8 BOM CSV with proper escaping', () => {
      const buf = formatter.toCsv(
        [
          { header: 'Name', key: 'name' },
          { header: 'Note', key: 'note' },
        ],
        [{ name: 'Burger, Deluxe', note: 'Extra "cheese"' }],
      );
      const text = buf.toString('utf-8');
      expect(text.charCodeAt(0)).toBe(0xfeff);
      expect(text).toContain('Name,Note');
      expect(text).toContain('"Burger, Deluxe","Extra ""cheese"""');
    });

    it('generates valid XLSX buffer with header metadata and totals', async () => {
      const buf = await formatter.toXlsx(
        [
          { header: 'Order #', key: 'orderId' },
          { header: 'Total (BDT)', key: 'total', numFmt: '#,##0.00', align: 'right' },
        ],
        [{ orderId: 'ORD001', total: 550 }],
        {
          title: 'Orders Report',
          dateRangeLabel: '2026-12-01 to 2026-12-19',
          scopeLabel: 'All Platform Restaurants',
          generatedBy: 'Admin User (admin@quickbite.com) • ADMIN',
          generatedAt: '2026-12-19',
        },
        { orderId: 'TOTAL (1)', total: 550 },
      );
      expect(Buffer.isBuffer(buf)).toBe(true);
      expect(buf.slice(0, 2).toString()).toBe('PK');
      expect(buf.length).toBeGreaterThan(1000);
    });

    it('generates valid PDF buffer for an order receipt/voucher', async () => {
      const order = {
        id: '55f48ecb-d08b-43e1-b208-c3c73f3017d8',
        customerId: 'cust-1',
        restaurantId: 'rest-1',
        status: OrderStatus.DELIVERED,
        subtotal: 400,
        deliveryFee: 50,
        platformFee: 20,
        totalAmount: 420, // includes 50 BDT voucher discount
        deliveryAddress: 'Nikunja 2, Dhaka',
        paymentMethod: 'bkash',
        paymentStatus: PaymentStatus.PAID,
        paymentTransactionId: 'TXN123456',
        placedAt: new Date('2026-12-19T10:00:00Z'),
        restaurant: { name: 'Spice Garden', address: 'Banani', phone: '01700000000' },
        customer: { fullName: 'Mashudh', email: 'c@test.com', phone: '01800000000' },
        items: [
          {
            quantity: 2,
            unitPrice: 200,
            menuItem: { name: 'Chicken Biryani' },
          },
        ],
      } as unknown as Order;

      const pdf = await formatter.toOrderReceiptPdf(order);
      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.slice(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(1000);
    });
  });

  describe('ReportsService role guards and validation', () => {
    it('blocks customer from downloading admin reports', async () => {
      await expect(
        service.generateReport('users', customerUser, { format: 'xlsx' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects unsupported report formats', async () => {
      await expect(
        service.generateReport('orders', adminUser, { format: 'txt' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects invalid date range when from > to', async () => {
      await expect(
        service.generateReport('orders', adminUser, {
          format: 'xlsx',
          from: '2026-12-20',
          to: '2026-12-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when report has 0 rows (never returns empty file)', async () => {
      orderRepo.createQueryBuilder.mockReturnValue(createMockQueryBuilder([]));

      await expect(
        service.generateReport('orders', adminUser, {
          format: 'xlsx',
          from: '2099-01-01',
          to: '2099-01-02',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('blocks owner from downloading report for a restaurant they do not own', async () => {
      restaurantRepo.find.mockResolvedValue([{ id: 'owned-rest-1', name: 'My Rest' }]);

      await expect(
        service.generateReport('orders', ownerUser, {
          format: 'xlsx',
          restaurantId: 'other-owner-rest',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows admin to filter orders report by a single restaurant', async () => {
      restaurantRepo.findOne.mockResolvedValue({ id: 'rest-1', name: 'Burger House' });
      const qb = createMockQueryBuilder([
        {
          id: 'order-1111-2222',
          placedAt: new Date('2026-12-19T09:00:00Z'),
          restaurant: { name: 'Burger House' },
          customer: { fullName: 'Ali' },
          agent: null,
          status: OrderStatus.DELIVERED,
          paymentMethod: 'cash',
          paymentStatus: PaymentStatus.PAID,
          subtotal: 300,
          deliveryFee: 50,
          platformFee: 20,
          totalAmount: 370,
        },
      ]);
      orderRepo.createQueryBuilder.mockReturnValue(qb);

      const res = await service.generateReport('orders', adminUser, {
        format: 'xlsx',
        restaurantId: 'rest-1',
      });

      expect(res.contentType).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(res.buffer.slice(0, 2).toString()).toBe('PK');
      expect(qb.andWhere).toHaveBeenCalledWith(
        'order.restaurantId = :restaurantId',
        { restaurantId: 'rest-1' },
      );
    });
  });

  describe('ReportsService PDF order receipt permissions', () => {
    it('throws NotFoundException if order does not exist', async () => {
      orderRepo.findOne.mockResolvedValue(null);
      await expect(
        service.generateOrderReceiptPdf('missing-id', customerUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('blocks another customer from downloading someone else order receipt', async () => {
      orderRepo.findOne.mockResolvedValue({
        id: 'ord-1',
        customerId: 'other-cust',
        restaurant: { ownerId: 'owner-1' },
      });
      await expect(
        service.generateOrderReceiptPdf('ord-1', customerUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows the order customer to download the PDF receipt', async () => {
      orderRepo.findOne.mockResolvedValue({
        id: '55f48ecb-d08b-43e1-b208-c3c73f3017d8',
        customerId: 'cust-1',
        status: OrderStatus.DELIVERED,
        subtotal: 200,
        deliveryFee: 50,
        platformFee: 20,
        totalAmount: 270,
        deliveryAddress: 'Dhaka',
        paymentMethod: 'cash',
        paymentStatus: PaymentStatus.PAID,
        placedAt: new Date(),
        restaurant: { ownerId: 'owner-1', name: 'Test Kitchen' },
        customer: { fullName: 'Customer User' },
        items: [],
      });

      const res = await service.generateOrderReceiptPdf(
        '55f48ecb-d08b-43e1-b208-c3c73f3017d8',
        customerUser,
      );
      expect(res.filename).toBe('QuickBite_Receipt_55F48ECB.pdf');
      expect(res.buffer.slice(0, 5).toString()).toBe('%PDF-');
    });
  });
});
