import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { Restaurant } from '../../restaurants/entities/restaurant.entity';
import { Order } from '../../orders/entities/order.entity';
import { Review } from '../../reviews/entities/review.entity';
import { RefreshToken } from '../../auth/entities/refresh-token.entity';

export enum UserRole {
  CUSTOMER = 'customer',
  OWNER = 'owner',
  AGENT = 'agent',
  ADMIN = 'admin',
}

export enum UserStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fullName: string;

  @Column({ unique: true })
  email: string;

  @Column()
  phone: string;

  @Column({ nullable: true })
  address: string;

  // Profile Picture
  @Column({ nullable: true })
  profilePicture: string;

  @Column({ nullable: true })
  profilePicturePublicId: string;

  // Email Change
  @Column({ nullable: true })
  pendingEmail: string;

  @Exclude()
  @Column({ nullable: true })
  emailChangeToken: string;

  @Exclude()
  @Column({ nullable: true })
  emailChangeTokenExpires: Date;

  // Two-Factor Authentication
  @Column({ default: false })
  twoFactorEnabled: boolean;

  @Exclude()
  @Column({ nullable: true })
  twoFactorSecret: string;

  @Exclude()
  @Column({ nullable: true })
  twoFactorBackupCodes: string; // JSON array

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.CUSTOMER,
  })
  role: UserRole;

  @Column({
    type: 'enum',
    enum: UserStatus,
    default: UserStatus.APPROVED,
  })
  status: UserStatus;

  @Column({ default: false })
  isDeleted: boolean;

  // For restaurant owners
  @Column({ nullable: true })
  businessName: string;

  @Column({ nullable: true })
  businessAddress: string;

  @Column({ nullable: true })
  taxId: string;

  // For delivery agents
  @Column({ nullable: true })
  nidNumber: string;

  @Column({ nullable: true })
  vehicleType: string;

  @Column({ nullable: true })
  vehicleNumber: string;

  @Column({ nullable: true })
  drivingLicense: string;

  @Column({ default: false })
  isOnDuty: boolean;

  @Exclude()
  @Column()
  passwordHash: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  approvedBy: string;

  @Column({ nullable: true })
  rejectionReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Exclude()
  @Column({ nullable: true })
  resetPasswordToken: string;

  @Exclude()
  @Column({ nullable: true })
  resetPasswordExpires: Date;

  @Column({ nullable: true })
  lastLogin: Date;

  // Relations
  @OneToMany(() => Restaurant, (restaurant) => restaurant.owner)
  restaurants: Restaurant[];

  @OneToMany(() => Order, (order) => order.customer)
  customerOrders: Order[];

  @OneToMany(() => Order, (order) => order.agent)
  agentOrders: Order[];

  // ✅ FIXED: Use 'customer' instead of 'user' to match the Review entity
  @OneToMany(() => Review, (review) => review.customer)
  reviews: Review[];

  @OneToMany(() => RefreshToken, (rt) => rt.user)
  refreshTokens: RefreshToken[];

  toJSON() {
    const {
      passwordHash,
      resetPasswordToken,
      resetPasswordExpires,
      emailChangeToken,
      emailChangeTokenExpires,
      twoFactorSecret,
      twoFactorBackupCodes,
      ...safe
    } = this;
    return safe;
  }
}