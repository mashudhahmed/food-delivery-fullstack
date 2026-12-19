import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('orders/:orderId/receipt')
  async downloadOrderReceipt(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Request() req: any,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.reportsService.generateOrderReceiptPdf(
      orderId,
      req.user,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':type')
  async downloadReport(
    @Param('type') type: string,
    @Query('format') format: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('restaurantId') restaurantId: string,
    @Request() req: any,
    @Res() res: Response,
  ) {
    const { buffer, contentType, filename } =
      await this.reportsService.generateReport(type, req.user, {
        format,
        from,
        to,
        restaurantId,
      });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
