import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { AgentShift } from './entities/agent-shift.entity';
import { CreateAgentShiftDto } from './dto/create-agent-shift.dto';

@Injectable()
export class AgentsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(AgentShift)
    private readonly shiftRepository: Repository<AgentShift>,
  ) {}

  async getDutyStatus(agentId: string): Promise<{ isOnDuty: boolean }> {
    const user = await this.userRepository.findOne({
      where: { id: agentId },
      select: ['id', 'isOnDuty'],
    });
    if (!user) {
      throw new NotFoundException('Agent not found');
    }
    return { isOnDuty: Boolean(user.isOnDuty) };
  }

  async updateDutyStatus(
    agentId: string,
    isOnDuty: boolean,
  ): Promise<{ isOnDuty: boolean }> {
    const result = await this.userRepository.update(
      { id: agentId },
      { isOnDuty },
    );
    if (!result.affected) {
      throw new NotFoundException('Agent not found');
    }
    return { isOnDuty };
  }

  async getShifts(agentId: string): Promise<AgentShift[]> {
    return this.shiftRepository.find({
      where: { agentId },
      order: { date: 'ASC', startTime: 'ASC' },
    });
  }

  async createShift(
    agentId: string,
    dto: CreateAgentShiftDto,
  ): Promise<AgentShift> {
    const shift = this.shiftRepository.create({
      agentId,
      date: dto.date,
      startTime: dto.startTime,
      endTime: dto.endTime,
      status: 'active',
      note: dto.note?.trim() || 'Custom Shift',
    });
    return this.shiftRepository.save(shift);
  }

  async deleteShift(agentId: string, shiftId: string): Promise<{ deleted: true; id: string }> {
    const shift = await this.shiftRepository.findOne({
      where: { id: shiftId, agentId },
    });
    if (!shift) {
      throw new NotFoundException('Shift not found');
    }
    await this.shiftRepository.remove(shift);
    return { deleted: true, id: shiftId };
  }
}
