import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AgentsService } from './agents.service';
import { User } from './entities/user.entity';
import { AgentShift } from './entities/agent-shift.entity';

describe('AgentsService', () => {
  let service: AgentsService;

  const mockUserRepo = {
    findOne: jest.fn(),
    update: jest.fn(),
  };

  const mockShiftRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentsService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(AgentShift), useValue: mockShiftRepo },
      ],
    }).compile();

    service = module.get<AgentsService>(AgentsService);
  });

  it('returns duty status for an existing agent', async () => {
    mockUserRepo.findOne.mockResolvedValue({ id: 'agent-1', isOnDuty: true });
    await expect(service.getDutyStatus('agent-1')).resolves.toEqual({ isOnDuty: true });
  });

  it('throws NotFoundException when fetching duty status for missing agent', async () => {
    mockUserRepo.findOne.mockResolvedValue(null);
    await expect(service.getDutyStatus('missing')).rejects.toThrow(NotFoundException);
  });

  it('updates duty status and returns updated state', async () => {
    mockUserRepo.update.mockResolvedValue({ affected: 1 });
    await expect(service.updateDutyStatus('agent-1', false)).resolves.toEqual({ isOnDuty: false });
    expect(mockUserRepo.update).toHaveBeenCalledWith({ id: 'agent-1' }, { isOnDuty: false });
  });

  it('throws NotFoundException when updating duty status for missing agent', async () => {
    mockUserRepo.update.mockResolvedValue({ affected: 0 });
    await expect(service.updateDutyStatus('missing', true)).rejects.toThrow(NotFoundException);
  });

  it('creates and saves a shift with trimmed note or default', async () => {
    const dto = { date: '2026-12-19', startTime: '11:30', endTime: '15:00', note: '  Lunch Rush  ' };
    const created = { id: 'shift-1', agentId: 'agent-1', ...dto, note: 'Lunch Rush', status: 'active' };
    mockShiftRepo.create.mockReturnValue(created);
    mockShiftRepo.save.mockResolvedValue(created);

    const res = await service.createShift('agent-1', dto);
    expect(mockShiftRepo.create).toHaveBeenCalledWith({
      agentId: 'agent-1',
      date: '2026-12-19',
      startTime: '11:30',
      endTime: '15:00',
      status: 'active',
      note: 'Lunch Rush',
    });
    expect(res).toEqual(created);
  });

  it('deletes a shift owned by the agent', async () => {
    const shift = { id: 'shift-1', agentId: 'agent-1' };
    mockShiftRepo.findOne.mockResolvedValue(shift);
    mockShiftRepo.remove.mockResolvedValue(shift);

    await expect(service.deleteShift('agent-1', 'shift-1')).resolves.toEqual({
      deleted: true,
      id: 'shift-1',
    });
  });

  it('throws NotFoundException when deleting non-existent or unowned shift', async () => {
    mockShiftRepo.findOne.mockResolvedValue(null);
    await expect(service.deleteShift('agent-1', 'shift-999')).rejects.toThrow(NotFoundException);
  });
});
