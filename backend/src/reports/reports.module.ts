import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Order } from '../orders/entities/order.entity';
import { Restaurant } from '../restaurants/entities/restaurant.entity';
import { User } from '../users/entities/user.entity';
import { ReportFormatterService } from './report-formatter.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, OrderItem, Restaurant, User, MenuItem]),
    AuthModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService, ReportFormatterService],
  exports: [ReportsService, ReportFormatterService],
})
export class ReportsModule {}
