import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateAgentDutyDto {
  @ApiProperty({ example: true, description: 'Whether the courier agent is currently on duty' })
  @IsBoolean()
  isOnDuty: boolean;
}
