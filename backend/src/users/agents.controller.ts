import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Request,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from './entities/user.entity';
import { AgentsService } from './agents.service';
import { CreateAgentShiftDto } from './dto/create-agent-shift.dto';
import { UpdateAgentDutyDto } from './dto/update-agent-duty.dto';

@ApiTags('agents')
@ApiBearerAuth()
@Controller('agents')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.AGENT)
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Get('duty')
  @ApiOperation({ summary: 'Get current courier duty status' })
  @ApiResponse({ status: 200, description: 'Returns agent duty status' })
  async getDutyStatus(@Request() req) {
    return this.agentsService.getDutyStatus(req.user.id);
  }

  @Patch('duty')
  @ApiOperation({ summary: 'Update current courier duty status' })
  @ApiResponse({ status: 200, description: 'Duty status updated' })
  async updateDutyStatus(@Request() req, @Body() dto: UpdateAgentDutyDto) {
    return this.agentsService.updateDutyStatus(req.user.id, dto.isOnDuty);
  }

  @Get('shifts')
  @ApiOperation({ summary: 'List scheduled shifts for current courier' })
  @ApiResponse({ status: 200, description: 'Returns scheduled shifts' })
  async getShifts(@Request() req) {
    return this.agentsService.getShifts(req.user.id);
  }

  @Post('shifts')
  @ApiOperation({ summary: 'Create a new delivery shift for current courier' })
  @ApiResponse({ status: 201, description: 'Shift created' })
  async createShift(@Request() req, @Body() dto: CreateAgentShiftDto) {
    return this.agentsService.createShift(req.user.id, dto);
  }

  @Delete('shifts/:id')
  @ApiOperation({ summary: 'Delete/cancel a scheduled shift' })
  @ApiResponse({ status: 200, description: 'Shift deleted' })
  async deleteShift(
    @Request() req,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.agentsService.deleteShift(req.user.id, id);
  }
}
