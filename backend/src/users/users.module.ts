// src/users/users.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { AgentShift } from './entities/agent-shift.entity';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { AgentsService } from './agents.service';
import { AgentsController } from './agents.controller';
import { AuthModule } from '../auth/auth.module';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
import { NotificationPreferencesModule } from './notification-preferences.module';
import { MailModule } from '../mail/mail.module';
import { TwoFactorService } from '../common/services/two-factor.service';
import { ImageValidatorService } from '../common/services/image-validator.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, AgentShift]),
    forwardRef(() => AuthModule),
    CloudinaryModule,
    NotificationPreferencesModule, // ✅ This is already imported
    MailModule,
  ],
  controllers: [UsersController, AgentsController],
  providers: [UsersService, AgentsService, TwoFactorService, ImageValidatorService],
  exports: [TypeOrmModule, UsersService, AgentsService, NotificationPreferencesModule], // ✅ Already exported
})
export class UsersModule {}