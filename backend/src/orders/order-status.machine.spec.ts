import { BadRequestException } from '@nestjs/common';
import { assertCanTransition } from './order-status.machine';
import { OrderStatus } from './entities/order.entity';

describe('OrderStatusMachine (assertCanTransition)', () => {
  it('allows valid forward lifecycle transitions', () => {
    expect(() => assertCanTransition(OrderStatus.PENDING, OrderStatus.PREPARING)).not.toThrow();
    expect(() => assertCanTransition(OrderStatus.PREPARING, OrderStatus.READY)).not.toThrow();
    expect(() => assertCanTransition(OrderStatus.READY, OrderStatus.PICKED_UP)).not.toThrow();
    expect(() => assertCanTransition(OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY)).not.toThrow();
    expect(() => assertCanTransition(OrderStatus.ON_THE_WAY, OrderStatus.DELIVERED)).not.toThrow();
  });

  it('allows cancellation from PENDING or PREPARING', () => {
    expect(() => assertCanTransition(OrderStatus.PENDING, OrderStatus.CANCELLED)).not.toThrow();
    expect(() => assertCanTransition(OrderStatus.PREPARING, OrderStatus.CANCELLED)).not.toThrow();
  });

  it('rejects skipping stages', () => {
    expect(() => assertCanTransition(OrderStatus.PENDING, OrderStatus.DELIVERED)).toThrow(BadRequestException);
    expect(() => assertCanTransition(OrderStatus.PREPARING, OrderStatus.ON_THE_WAY)).toThrow(BadRequestException);
    expect(() => assertCanTransition(OrderStatus.READY, OrderStatus.DELIVERED)).toThrow(BadRequestException);
  });

  it('rejects transitions from terminal states DELIVERED and CANCELLED', () => {
    expect(() => assertCanTransition(OrderStatus.DELIVERED, OrderStatus.CANCELLED)).toThrow(BadRequestException);
    expect(() => assertCanTransition(OrderStatus.DELIVERED, OrderStatus.PENDING)).toThrow(BadRequestException);
    expect(() => assertCanTransition(OrderStatus.CANCELLED, OrderStatus.PREPARING)).toThrow(BadRequestException);
  });
});
