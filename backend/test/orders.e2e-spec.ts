import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './test-app.helper';

describe('Orders (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should reject order creation without auth', () => {
    return request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({})
      .expect(401);
  });

  it('should reject multi-order creation without auth', () => {
    return request(app.getHttpServer())
      .post('/api/v1/orders/multi')
      .send({})
      .expect(401);
  });

  it('should reject agent available orders without auth', () => {
    return request(app.getHttpServer())
      .get('/api/v1/orders/available')
      .expect(401);
  });
});
