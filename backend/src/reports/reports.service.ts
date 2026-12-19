import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Order, OrderStatus } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Restaurant } from '../restaurants/entities/restaurant.entity';
import { User, UserRole, UserStatus } from '../users/entities/user.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { ReportFormatterService } from './report-formatter.service';
import {
  MAX_ROWS_BY_ROLE,
  ROLE_ALLOWED_REPORTS,
  ReportFormat,
  ReportMeta,
  ReportQueryOptions,
  ReportResult,
} from './reports.types';

export interface RequestUser {
  id: string;
  email: string;
  fullName?: string;
  role: UserRole;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    @InjectRepository(Restaurant)
    private readonly restaurantRepository: Repository<Restaurant>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(MenuItem)
    private readonly menuItemRepository: Repository<MenuItem>,
    private readonly formatter: ReportFormatterService,
  ) {}

  private parseDateRange(from?: string, to?: string): {
    startDate?: Date;
    endDate?: Date;
    label: string;
  } {
    let startDate: Date | undefined;
    let endDate: Date | undefined;

    if (from) {
      startDate = new Date(from);
      if (isNaN(startDate.getTime())) {
        throw new BadRequestException('Invalid "from" date format');
      }
      startDate.setHours(0, 0, 0, 0);
    }

    if (to) {
      endDate = new Date(to);
      if (isNaN(endDate.getTime())) {
        throw new BadRequestException('Invalid "to" date format');
      }
      endDate.setHours(23, 59, 59, 999);
    }

    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('"from" date cannot be after "to" date');
    }

    const label =
      from && to
        ? `${from} to ${to}`
        : from
          ? `From ${from}`
          : to
            ? `Up to ${to}`
            : 'All Dates';

    return { startDate, endDate, label };
  }

  private applyDateFilter<T extends object>(
    qb: SelectQueryBuilder<T>,
    column: string,
    startDate?: Date,
    endDate?: Date,
  ) {
    if (startDate) {
      qb.andWhere(`${column} >= :startDate`, { startDate });
    }
    if (endDate) {
      qb.andWhere(`${column} <= :endDate`, { endDate });
    }
  }

  private normalizeFormat(format?: string): ReportFormat {
    const f = (format || 'xlsx').toLowerCase();
    if (f !== 'csv' && f !== 'xlsx') {
      throw new BadRequestException('Invalid format. Supported formats: csv, xlsx');
    }
    return f;
  }

  async generateReport(
    type: string,
    user: RequestUser,
    options: ReportQueryOptions,
  ): Promise<{
    buffer: Buffer;
    contentType: string;
    filename: string;
  }> {
    const allowed = ROLE_ALLOWED_REPORTS[user.role] || [];
    if (!allowed.includes(type)) {
      throw new ForbiddenException(
        `Role "${user.role}" is not allowed to export "${type}" reports. Allowed: ${allowed.join(', ')}`,
      );
    }

    const format = this.normalizeFormat(options.format);
    const { startDate, endDate, label: dateRangeLabel } = this.parseDateRange(
      options.from,
      options.to,
    );
    const maxRows = MAX_ROWS_BY_ROLE[user.role] || 1000;

    let result: ReportResult;
    if (user.role === UserRole.ADMIN) {
      result = await this.buildAdminReport(
        type,
        options.restaurantId,
        startDate,
        endDate,
        maxRows,
      );
    } else if (user.role === UserRole.OWNER) {
      result = await this.buildOwnerReport(
        type,
        user.id,
        options.restaurantId,
        startDate,
        endDate,
        maxRows,
      );
    } else if (user.role === UserRole.AGENT) {
      result = await this.buildAgentReport(type, user.id, startDate, endDate, maxRows);
    } else {
      result = await this.buildCustomerReport(type, user.id, startDate, endDate, maxRows);
    }

    if (!result.rows || result.rows.length === 0) {
      throw new NotFoundException('No data found for the selected filters');
    }

    const meta: ReportMeta = {
      title: result.title,
      dateRangeLabel,
      scopeLabel: result.scopeLabel,
      generatedBy: `${user.fullName || user.email} (${user.email}) • ${user.role.toUpperCase()}`,
      generatedAt: new Date().toLocaleString(),
    };

    const timestamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      const buffer = this.formatter.toCsv(result.columns, result.rows);
      return {
        buffer,
        contentType: 'text/csv; charset=utf-8',
        filename: `${result.filePrefix}_${timestamp}.csv`,
      };
    }

    const buffer = await this.formatter.toXlsx(
      result.columns,
      result.rows,
      meta,
      result.totalsRow,
    );
    return {
      buffer,
      contentType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${result.filePrefix}_${timestamp}.xlsx`,
    };
  }

  private async buildAdminReport(
    type: string,
    restaurantId: string | undefined,
    startDate: Date | undefined,
    endDate: Date | undefined,
    maxRows: number,
  ): Promise<ReportResult> {
    let selectedRestaurant: Restaurant | null = null;
    if (
      restaurantId &&
      restaurantId !== 'all' &&
      ['orders', 'restaurants', 'analytics'].includes(type)
    ) {
      selectedRestaurant = await this.restaurantRepository.findOne({
        where: { id: restaurantId, isDeleted: false },
      });
      if (!selectedRestaurant) {
        throw new NotFoundException('Restaurant not found');
      }
    }

    switch (type) {
      case 'orders': {
        const qb = this.orderRepository
          .createQueryBuilder('order')
          .leftJoinAndSelect('order.restaurant', 'restaurant')
          .leftJoinAndSelect('order.customer', 'customer')
          .leftJoinAndSelect('order.agent', 'agent')
          .orderBy('order.placedAt', 'DESC')
          .take(maxRows);
        if (selectedRestaurant) {
          qb.andWhere('order.restaurantId = :restaurantId', {
            restaurantId: selectedRestaurant.id,
          });
        }
        this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
        const orders = await qb.getMany();

        const rows = orders.map((o) => ({
          orderId: o.id.slice(0, 8).toUpperCase(),
          placedAt: new Date(o.placedAt).toISOString().slice(0, 16).replace('T', ' '),
          restaurant: o.restaurant?.name || '-',
          customer: o.customerName || o.customer?.fullName || '-',
          agent: o.agent?.fullName || 'Unassigned',
          status: o.status,
          paymentMethod: o.paymentMethod || 'cash',
          paymentStatus: o.paymentStatus,
          subtotal: Number(o.subtotal || 0),
          deliveryFee: Number(o.deliveryFee || 0),
          platformFee: Number(o.platformFee || 0),
          totalAmount: Number(o.totalAmount || 0),
        }));

        const totalRevenue = rows.reduce((s, r) => s + r.totalAmount, 0);
        return {
          title: 'Platform Orders Report',
          filePrefix: 'admin_orders_report',
          scopeLabel: selectedRestaurant
            ? selectedRestaurant.name
            : 'All Platform Restaurants',
          columns: [
            { header: 'Order #', key: 'orderId', width: 14 },
            { header: 'Placed At', key: 'placedAt', width: 18 },
            { header: 'Restaurant', key: 'restaurant', width: 24 },
            { header: 'Customer', key: 'customer', width: 20 },
            { header: 'Delivery Agent', key: 'agent', width: 20 },
            { header: 'Status', key: 'status', width: 14 },
            { header: 'Payment', key: 'paymentMethod', width: 12 },
            { header: 'Pay Status', key: 'paymentStatus', width: 12 },
            { header: 'Subtotal (BDT)', key: 'subtotal', width: 15, numFmt: '#,##0.00', align: 'right' },
            { header: 'Delivery (BDT)', key: 'deliveryFee', width: 15, numFmt: '#,##0.00', align: 'right' },
            { header: 'Platform (BDT)', key: 'platformFee', width: 15, numFmt: '#,##0.00', align: 'right' },
            { header: 'Total (BDT)', key: 'totalAmount', width: 16, numFmt: '#,##0.00', align: 'right' },
          ],
          rows,
          totalsRow: rows.length
            ? {
                orderId: `TOTAL (${rows.length})`,
                totalAmount: Number(totalRevenue.toFixed(2)),
              }
            : undefined,
        };
      }

      case 'users': {
        const qb = this.userRepository
          .createQueryBuilder('user')
          .orderBy('user.createdAt', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'user.createdAt', startDate, endDate);
        const users = await qb.getMany();
        const rows = users.map((u) => ({
          id: u.id.slice(0, 8).toUpperCase(),
          fullName: u.fullName,
          email: u.email,
          phone: u.phone || '-',
          role: u.role,
          status: u.status,
          joinedAt: new Date(u.createdAt).toISOString().slice(0, 10),
        }));
        return {
          title: 'Platform Users Report',
          filePrefix: 'admin_users_report',
          scopeLabel: 'All Users',
          columns: [
            { header: 'User ID', key: 'id', width: 14 },
            { header: 'Full Name', key: 'fullName', width: 24 },
            { header: 'Email', key: 'email', width: 28 },
            { header: 'Phone', key: 'phone', width: 16 },
            { header: 'Role', key: 'role', width: 12 },
            { header: 'Status', key: 'status', width: 12 },
            { header: 'Joined Date', key: 'joinedAt', width: 14 },
          ],
          rows,
        };
      }

      case 'restaurants': {
        const qb = this.restaurantRepository
          .createQueryBuilder('restaurant')
          .leftJoinAndSelect('restaurant.owner', 'owner')
          .where('restaurant.isDeleted = :isDeleted', { isDeleted: false })
          .orderBy('restaurant.createdAt', 'DESC')
          .take(maxRows);
        if (selectedRestaurant) {
          qb.andWhere('restaurant.id = :restaurantId', {
            restaurantId: selectedRestaurant.id,
          });
        }
        this.applyDateFilter(qb, 'restaurant.createdAt', startDate, endDate);
        const restaurants = await qb.getMany();
        const rows = restaurants.map((r) => ({
          id: r.id.slice(0, 8).toUpperCase(),
          name: r.name,
          cuisineType: r.cuisineType,
          owner: r.owner?.fullName || '-',
          phone: r.phone,
          rating: Number(r.rating || 0),
          isOpen: r.isOpen ? 'Open' : 'Closed',
          isVerified: r.isVerified ? 'Verified' : 'Pending',
          createdAt: new Date(r.createdAt).toISOString().slice(0, 10),
        }));
        return {
          title: 'Restaurants Report',
          filePrefix: 'admin_restaurants_report',
          scopeLabel: selectedRestaurant
            ? selectedRestaurant.name
            : 'All Active Restaurants',
          columns: [
            { header: 'ID', key: 'id', width: 14 },
            { header: 'Restaurant Name', key: 'name', width: 26 },
            { header: 'Cuisine', key: 'cuisineType', width: 16 },
            { header: 'Owner', key: 'owner', width: 22 },
            { header: 'Phone', key: 'phone', width: 16 },
            { header: 'Rating', key: 'rating', width: 10, numFmt: '0.00', align: 'right' },
            { header: 'Status', key: 'isOpen', width: 10 },
            { header: 'Verification', key: 'isVerified', width: 14 },
            { header: 'Created Date', key: 'createdAt', width: 14 },
          ],
          rows,
        };
      }

      case 'applications': {
        const qb = this.userRepository
          .createQueryBuilder('user')
          .where('user.status = :status', { status: UserStatus.PENDING })
          .orderBy('user.createdAt', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'user.createdAt', startDate, endDate);
        const pending = await qb.getMany();
        const rows = pending.map((u) => ({
          id: u.id.slice(0, 8).toUpperCase(),
          fullName: u.fullName,
          email: u.email,
          phone: u.phone || '-',
          role: u.role,
          appliedAt: new Date(u.createdAt).toISOString().slice(0, 10),
        }));
        return {
          title: 'Pending Partner Applications',
          filePrefix: 'admin_applications_report',
          scopeLabel: 'Pending Approvals',
          columns: [
            { header: 'User ID', key: 'id', width: 14 },
            { header: 'Applicant Name', key: 'fullName', width: 24 },
            { header: 'Email', key: 'email', width: 28 },
            { header: 'Phone', key: 'phone', width: 16 },
            { header: 'Requested Role', key: 'role', width: 16 },
            { header: 'Applied Date', key: 'appliedAt', width: 14 },
          ],
          rows,
        };
      }

      case 'agents':
      case 'delivery-agents': {
        const qb = this.userRepository
          .createQueryBuilder('user')
          .where('user.role = :role', { role: UserRole.AGENT })
          .orderBy('user.createdAt', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'user.createdAt', startDate, endDate);
        const agents = await qb.getMany();
        const rows = agents.map((a) => ({
          id: a.id.slice(0, 8).toUpperCase(),
          fullName: a.fullName,
          email: a.email,
          phone: a.phone || '-',
          status: a.status,
          joinedAt: new Date(a.createdAt).toISOString().slice(0, 10),
        }));
        return {
          title: 'Delivery Agents Report',
          filePrefix: 'admin_delivery_agents_report',
          scopeLabel: 'All Delivery Agents',
          columns: [
            { header: 'Agent ID', key: 'id', width: 14 },
            { header: 'Full Name', key: 'fullName', width: 24 },
            { header: 'Email', key: 'email', width: 28 },
            { header: 'Phone', key: 'phone', width: 16 },
            { header: 'Status', key: 'status', width: 14 },
            { header: 'Joined Date', key: 'joinedAt', width: 14 },
          ],
          rows,
        };
      }

      case 'analytics': {
        const qb = this.orderRepository
          .createQueryBuilder('order')
          .select("TO_CHAR(order.placedAt, 'YYYY-MM-DD')", 'date')
          .addSelect('COUNT(order.id)', 'orderCount')
          .addSelect(
            "SUM(CASE WHEN order.status != 'cancelled' THEN order.totalAmount ELSE 0 END)",
            'grossRevenue',
          )
          .addSelect(
            "SUM(CASE WHEN order.status != 'cancelled' THEN order.platformFee ELSE 0 END)",
            'platformRevenue',
          )
          .groupBy("TO_CHAR(order.placedAt, 'YYYY-MM-DD')")
          .orderBy('date', 'DESC')
          .take(maxRows);
        if (selectedRestaurant) {
          qb.where('order.restaurantId = :restaurantId', {
            restaurantId: selectedRestaurant.id,
          });
        }
        this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
        const raw = await qb.getRawMany();
        const rows = raw.map((r) => ({
          date: r.date,
          orderCount: Number(r.orderCount || 0),
          grossRevenue: Number(Number(r.grossRevenue || 0).toFixed(2)),
          platformRevenue: Number(Number(r.platformRevenue || 0).toFixed(2)),
        }));
        const totalOrders = rows.reduce((s, r) => s + r.orderCount, 0);
        const totalGross = rows.reduce((s, r) => s + r.grossRevenue, 0);
        const totalPlatform = rows.reduce((s, r) => s + r.platformRevenue, 0);
        return {
          title: 'Daily Revenue & Analytics Report',
          filePrefix: 'admin_analytics_report',
          scopeLabel: selectedRestaurant
            ? selectedRestaurant.name
            : 'Platform Analytics',
          columns: [
            { header: 'Date', key: 'date', width: 16 },
            { header: 'Total Orders', key: 'orderCount', width: 16, numFmt: '#,##0', align: 'right' },
            { header: 'Gross Revenue (BDT)', key: 'grossRevenue', width: 22, numFmt: '#,##0.00', align: 'right' },
            { header: 'Platform Fees (BDT)', key: 'platformRevenue', width: 22, numFmt: '#,##0.00', align: 'right' },
          ],
          rows,
          totalsRow: rows.length
            ? {
                date: 'TOTAL',
                orderCount: totalOrders,
                grossRevenue: Number(totalGross.toFixed(2)),
                platformRevenue: Number(totalPlatform.toFixed(2)),
              }
            : undefined,
        };
      }

      default:
        throw new BadRequestException(`Unsupported admin report type "${type}"`);
    }
  }

  private async buildOwnerReport(
    type: string,
    ownerId: string,
    restaurantId: string | undefined,
    startDate: Date | undefined,
    endDate: Date | undefined,
    maxRows: number,
  ): Promise<ReportResult> {
    const ownedRestaurants = await this.restaurantRepository.find({
      where: { ownerId, isDeleted: false },
    });

    if (ownedRestaurants.length === 0) {
      throw new NotFoundException('No restaurants found for your account');
    }

    let targetIds = ownedRestaurants.map((r) => r.id);
    let scopeLabel = `All My Restaurants (${ownedRestaurants.length})`;

    if (restaurantId && restaurantId !== 'all') {
      const match = ownedRestaurants.find((r) => r.id === restaurantId);
      if (!match) {
        throw new ForbiddenException(
          'You do not have permission to access reports for this restaurant',
        );
      }
      targetIds = [match.id];
      scopeLabel = match.name;
    }

    switch (type) {
      case 'orders': {
        const qb = this.orderRepository
          .createQueryBuilder('order')
          .leftJoinAndSelect('order.restaurant', 'restaurant')
          .leftJoinAndSelect('order.customer', 'customer')
          .where('order.restaurantId IN (:...targetIds)', { targetIds })
          .orderBy('order.placedAt', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
        const orders = await qb.getMany();

        const rows = orders.map((o) => ({
          orderId: o.id.slice(0, 8).toUpperCase(),
          placedAt: new Date(o.placedAt).toISOString().slice(0, 16).replace('T', ' '),
          restaurant: o.restaurant?.name || '-',
          customer: o.customerName || o.customer?.fullName || '-',
          status: o.status,
          paymentMethod: o.paymentMethod || 'cash',
          paymentStatus: o.paymentStatus,
          subtotal: Number(o.subtotal || 0),
          totalAmount: Number(o.totalAmount || 0),
        }));
        const totalSales = rows.reduce((s, r) => s + r.subtotal, 0);
        return {
          title: 'Restaurant Orders Report',
          filePrefix: 'owner_orders_report',
          scopeLabel,
          columns: [
            { header: 'Order #', key: 'orderId', width: 14 },
            { header: 'Placed At', key: 'placedAt', width: 18 },
            { header: 'Restaurant', key: 'restaurant', width: 24 },
            { header: 'Customer', key: 'customer', width: 20 },
            { header: 'Status', key: 'status', width: 14 },
            { header: 'Payment', key: 'paymentMethod', width: 12 },
            { header: 'Pay Status', key: 'paymentStatus', width: 12 },
            { header: 'Food Subtotal (BDT)', key: 'subtotal', width: 20, numFmt: '#,##0.00', align: 'right' },
            { header: 'Order Total (BDT)', key: 'totalAmount', width: 18, numFmt: '#,##0.00', align: 'right' },
          ],
          rows,
          totalsRow: rows.length
            ? {
                orderId: `TOTAL (${rows.length})`,
                subtotal: Number(totalSales.toFixed(2)),
              }
            : undefined,
        };
      }

      case 'revenue-summary': {
        const qb = this.orderRepository
          .createQueryBuilder('order')
          .leftJoin('order.restaurant', 'restaurant')
          .select('restaurant.name', 'restaurantName')
          .addSelect("TO_CHAR(order.placedAt, 'YYYY-MM-DD')", 'date')
          .addSelect('COUNT(order.id)', 'ordersCount')
          .addSelect(
            "SUM(CASE WHEN order.status = 'delivered' THEN order.subtotal ELSE 0 END)",
            'deliveredRevenue',
          )
          .addSelect(
            "SUM(CASE WHEN order.status = 'cancelled' THEN 1 ELSE 0 END)",
            'cancelledCount',
          )
          .where('order.restaurantId IN (:...targetIds)', { targetIds })
          .groupBy('restaurant.name')
          .addGroupBy("TO_CHAR(order.placedAt, 'YYYY-MM-DD')")
          .orderBy('date', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
        const raw = await qb.getRawMany();
        const rows = raw.map((r) => ({
          date: r.date,
          restaurantName: r.restaurantName || '-',
          ordersCount: Number(r.ordersCount || 0),
          cancelledCount: Number(r.cancelledCount || 0),
          deliveredRevenue: Number(Number(r.deliveredRevenue || 0).toFixed(2)),
        }));
        const totalOrders = rows.reduce((s, r) => s + r.ordersCount, 0);
        const totalRev = rows.reduce((s, r) => s + r.deliveredRevenue, 0);
        return {
          title: 'Restaurant Revenue Summary',
          filePrefix: 'owner_revenue_summary',
          scopeLabel,
          columns: [
            { header: 'Date', key: 'date', width: 14 },
            { header: 'Restaurant', key: 'restaurantName', width: 26 },
            { header: 'Total Orders', key: 'ordersCount', width: 14, numFmt: '#,##0', align: 'right' },
            { header: 'Cancelled', key: 'cancelledCount', width: 14, numFmt: '#,##0', align: 'right' },
            { header: 'Delivered Sales (BDT)', key: 'deliveredRevenue', width: 22, numFmt: '#,##0.00', align: 'right' },
          ],
          rows,
          totalsRow: rows.length
            ? {
                date: 'TOTAL',
                ordersCount: totalOrders,
                deliveredRevenue: Number(totalRev.toFixed(2)),
              }
            : undefined,
        };
      }

      case 'menu-performance': {
        const qb = this.orderItemRepository
          .createQueryBuilder('item')
          .innerJoin('item.order', 'order')
          .innerJoin('item.menuItem', 'menuItem')
          .innerJoin('order.restaurant', 'restaurant')
          .select('menuItem.name', 'itemName')
          .addSelect('menuItem.category', 'category')
          .addSelect('restaurant.name', 'restaurantName')
          .addSelect('SUM(item.quantity)', 'quantitySold')
          .addSelect('SUM(item.quantity * item.unitPrice)', 'grossSales')
          .where('order.restaurantId IN (:...targetIds)', { targetIds })
          .andWhere('order.status != :cancelled', { cancelled: OrderStatus.CANCELLED })
          .groupBy('menuItem.name')
          .addGroupBy('menuItem.category')
          .addGroupBy('restaurant.name')
          .orderBy('SUM(item.quantity)', 'DESC')
          .take(maxRows);
        this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
        const raw = await qb.getRawMany();
        const rows = raw.map((r) => ({
          itemName: r.itemName,
          category: r.category,
          restaurantName: r.restaurantName,
          quantitySold: Number(r.quantitySold || 0),
          grossSales: Number(Number(r.grossSales || 0).toFixed(2)),
        }));
        const totalQty = rows.reduce((s, r) => s + r.quantitySold, 0);
        const totalSales = rows.reduce((s, r) => s + r.grossSales, 0);
        return {
          title: 'Menu Item Performance Report',
          filePrefix: 'owner_menu_performance',
          scopeLabel,
          columns: [
            { header: 'Menu Item', key: 'itemName', width: 28 },
            { header: 'Category', key: 'category', width: 16 },
            { header: 'Restaurant', key: 'restaurantName', width: 24 },
            { header: 'Qty Sold', key: 'quantitySold', width: 14, numFmt: '#,##0', align: 'right' },
            { header: 'Gross Sales (BDT)', key: 'grossSales', width: 20, numFmt: '#,##0.00', align: 'right' },
          ],
          rows,
          totalsRow: rows.length
            ? {
                itemName: 'TOTAL',
                quantitySold: totalQty,
                grossSales: Number(totalSales.toFixed(2)),
              }
            : undefined,
        };
      }

      default:
        throw new BadRequestException(`Unsupported owner report type "${type}"`);
    }
  }

  private async buildAgentReport(
    type: string,
    agentId: string,
    startDate: Date | undefined,
    endDate: Date | undefined,
    maxRows: number,
  ): Promise<ReportResult> {
    const qb = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.restaurant', 'restaurant')
      .where('order.agentId = :agentId', { agentId })
      .orderBy('order.placedAt', 'DESC')
      .take(maxRows);

    if (type === 'earnings') {
      qb.andWhere('order.status = :delivered', { delivered: OrderStatus.DELIVERED });
    }
    this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
    const orders = await qb.getMany();

    if (type === 'deliveries') {
      const rows = orders.map((o) => ({
        orderId: o.id.slice(0, 8).toUpperCase(),
        placedAt: new Date(o.placedAt).toISOString().slice(0, 16).replace('T', ' '),
        restaurant: o.restaurant?.name || '-',
        deliveryAddress: o.deliveryAddress,
        status: o.status,
        deliveryFee: Number(o.deliveryFee || 0),
      }));
      return {
        title: 'Delivery History Report',
        filePrefix: 'agent_deliveries_report',
        scopeLabel: 'Assigned Deliveries',
        columns: [
          { header: 'Order #', key: 'orderId', width: 14 },
          { header: 'Date & Time', key: 'placedAt', width: 18 },
          { header: 'Restaurant', key: 'restaurant', width: 24 },
          { header: 'Delivery Address', key: 'deliveryAddress', width: 32 },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Delivery Fee (BDT)', key: 'deliveryFee', width: 18, numFmt: '#,##0.00', align: 'right' },
        ],
        rows,
      };
    }

    const rows = orders.map((o) => ({
      orderId: o.id.slice(0, 8).toUpperCase(),
      completedAt: new Date(o.updatedAt || o.placedAt).toISOString().slice(0, 16).replace('T', ' '),
      restaurant: o.restaurant?.name || '-',
      paymentMethod: o.paymentMethod || 'cash',
      orderTotal: Number(o.totalAmount || 0),
      deliveryEarning: Number(o.deliveryFee || 0),
    }));
    const totalEarned = rows.reduce((s, r) => s + r.deliveryEarning, 0);
    return {
      title: 'Delivery Earnings Report',
      filePrefix: 'agent_earnings_report',
      scopeLabel: 'Completed Deliveries',
      columns: [
        { header: 'Order #', key: 'orderId', width: 14 },
        { header: 'Delivered At', key: 'completedAt', width: 18 },
        { header: 'Restaurant', key: 'restaurant', width: 24 },
        { header: 'Payment Method', key: 'paymentMethod', width: 16 },
        { header: 'Order Total (BDT)', key: 'orderTotal', width: 18, numFmt: '#,##0.00', align: 'right' },
        { header: 'Your Earning (BDT)', key: 'deliveryEarning', width: 20, numFmt: '#,##0.00', align: 'right' },
      ],
      rows,
      totalsRow: rows.length
        ? {
            orderId: `TOTAL (${rows.length})`,
            deliveryEarning: Number(totalEarned.toFixed(2)),
          }
        : undefined,
    };
  }

  private async buildCustomerReport(
    type: string,
    customerId: string,
    startDate: Date | undefined,
    endDate: Date | undefined,
    maxRows: number,
  ): Promise<ReportResult> {
    if (type !== 'orders') {
      throw new BadRequestException(`Unsupported customer report type "${type}"`);
    }
    const qb = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.restaurant', 'restaurant')
      .where('order.customerId = :customerId', { customerId })
      .orderBy('order.placedAt', 'DESC')
      .take(maxRows);
    this.applyDateFilter(qb, 'order.placedAt', startDate, endDate);
    const orders = await qb.getMany();

    const rows = orders.map((o) => ({
      orderId: o.id.slice(0, 8).toUpperCase(),
      placedAt: new Date(o.placedAt).toISOString().slice(0, 16).replace('T', ' '),
      restaurant: o.restaurant?.name || '-',
      status: o.status,
      paymentMethod: o.paymentMethod || 'cash',
      paymentStatus: o.paymentStatus,
      totalAmount: Number(o.totalAmount || 0),
    }));
    const totalSpent = rows.reduce((s, r) => s + r.totalAmount, 0);
    return {
      title: 'My Order History Report',
      filePrefix: 'customer_orders_report',
      scopeLabel: 'Personal Orders',
      columns: [
        { header: 'Order #', key: 'orderId', width: 14 },
        { header: 'Order Date', key: 'placedAt', width: 18 },
        { header: 'Restaurant', key: 'restaurant', width: 26 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Payment', key: 'paymentMethod', width: 12 },
        { header: 'Pay Status', key: 'paymentStatus', width: 12 },
        { header: 'Total (BDT)', key: 'totalAmount', width: 16, numFmt: '#,##0.00', align: 'right' },
      ],
      rows,
      totalsRow: rows.length
        ? {
            orderId: `TOTAL (${rows.length})`,
            totalAmount: Number(totalSpent.toFixed(2)),
          }
        : undefined,
    };
  }

  async generateOrderReceiptPdf(
    orderId: string,
    user: RequestUser,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items', 'items.menuItem', 'restaurant', 'customer'],
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const isOwner = order.restaurant?.ownerId === user.id;
    const isCustomer = order.customerId === user.id;
    const isAdmin = user.role === UserRole.ADMIN;

    if (!isAdmin && !isOwner && !isCustomer) {
      throw new ForbiddenException('You do not have permission to download this receipt');
    }

    const buffer = await this.formatter.toOrderReceiptPdf(order);
    const shortId = order.id.slice(0, 8).toUpperCase();
    return {
      buffer,
      filename: `QuickBite_Receipt_${shortId}.pdf`,
    };
  }
}
