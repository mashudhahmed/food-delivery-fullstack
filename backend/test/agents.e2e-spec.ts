import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './test-app.helper';

describe('Agents (e2e)', () => {
  let app: INestApplication;
  let customerToken: string;

  beforeAll(async () => {
    app = await createTestApp();

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'E2E Role Guard Customer',
        email: `e2e.customer.${Date.now()}@example.com`,
        password: 'Test@1234',
        phone: '01712345679',
        role: 'customer',
      });

    customerToken = res.body?.data?.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access to agent duty and shifts', async () => {
    await request(app.getHttpServer()).get('/api/v1/agents/duty').expect(401);
    await request(app.getHttpServer()).get('/api/v1/agents/shifts').expect(401);
  });

  it('forbids non-agent (customer) from accessing agent duty and shifts', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/agents/duty')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/agents/shifts')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/agents/shifts')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ date: '2026-12-19', startTime: '11:30', endTime: '15:00' })
      .expect(403);
  });
});
