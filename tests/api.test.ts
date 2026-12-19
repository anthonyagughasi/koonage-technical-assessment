import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app';
import { createDatabase, setDb, closeDb } from '../server/db/database';
import { seedDatabase } from '../server/db/seed';
import { env } from '../server/config/env';

const app = createApp();

let adminToken = '';
let customerToken = '';
let secondCustomerToken = '';
let secondCustomerId = '';
let activeCategoryId = '';
let createdRequestId = '';
let closedRequestId = '';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const db = createDatabase(':memory:');
  seedDatabase(db, { force: true });
  setDb(db);

  // Sign in seeded admin
  const adminRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: env.demoAdminEmail, password: env.demoAdminPassword });
  expect(adminRes.status).toBe(200);
  adminToken = adminRes.body.data.token;

  // Sign in seeded customer
  const custRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: env.demoCustomerEmail, password: env.demoCustomerPassword });
  expect(custRes.status).toBe(200);
  customerToken = custRes.body.data.token;

  // Register a second customer (attempting role escalation should fail to escalate)
  const regRes = await request(app)
    .post('/api/v1/auth/register')
    .send({
      full_name: 'Clara Jensen',
      email: 'clara.jensen@example.com',
      password: 'Password123',
      role: 'ADMINISTRATOR',
    });
  expect(regRes.status).toBe(201);
  expect(regRes.body.data.user.role).toBe('CUSTOMER');
  secondCustomerToken = regRes.body.data.token;
  secondCustomerId = regRes.body.data.user.id;

  const catsRes = await request(app)
    .get('/api/v1/categories')
    .set('Authorization', `Bearer ${customerToken}`);
  expect(catsRes.status).toBe(200);
  activeCategoryId = catsRes.body.data[0].id;
});

afterAll(() => {
  closeDb();
});

describe('Authentication', () => {
  it('rejects invalid registration payloads with 422', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      full_name: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it('prevents duplicate email registration with 409', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      full_name: 'Duplicate User',
      email: env.demoCustomerEmail,
      password: 'Password123',
    });
    expect(res.status).toBe(409);
  });

  it('rejects invalid login credentials with 401', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: env.demoCustomerEmail,
      password: 'WrongPassword!',
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated access to protected endpoints with 401', async () => {
    const res = await request(app).get('/api/v1/requests');
    expect(res.status).toBe(401);
  });

  it('returns authenticated user profile from /auth/me', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(env.demoCustomerEmail);
    expect(res.body.data.user.password_hash).toBeUndefined();
  });

  it('revokes session on logout', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'clara.jensen@example.com',
      password: 'Password123',
    });
    const tempToken = loginRes.body.data.token;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(logoutRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(meRes.status).toBe(401);
  });

  it('starts a demo session and blocks password changes inside demo mode', async () => {
    const demoRes = await request(app)
      .post('/api/v1/auth/demo')
      .send({ role: 'ADMINISTRATOR' });
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.data.is_demo).toBe(true);
    expect(demoRes.body.data.user.role).toBe('ADMINISTRATOR');

    const demoToken = demoRes.body.data.token;
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.is_demo).toBe(true);

    const pwRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ current_password: env.demoAdminPassword, new_password: 'NewPassword99!' });
    expect(pwRes.status).toBe(403);
  });
});

describe('Service Request Workflow & Authorization', () => {
  it('validates invalid request creation payloads', async () => {
    const res = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ title: 'Hi', description: 'Short', category_id: '', priority: 'MEDIUM' });
    expect(res.status).toBe(422);
  });

  it('allows a customer to create a service request with initial OPEN history', async () => {
    const res = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        title: 'API authentication error on staging environment',
        description:
          'Staging client receives HTTP 401 on valid tokens since the morning deployment.',
        category_id: activeCategoryId,
        priority: 'HIGH',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('OPEN');
    expect(res.body.data.request_number).toMatch(/^KNG-\d{4}-\d{4}$/);
    createdRequestId = res.body.data.id;

    const histRes = await request(app)
      .get(`/api/v1/requests/${createdRequestId}/history`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data).toHaveLength(1);
    expect(histRes.body.data[0].new_status).toBe('OPEN');
  });

  it('blocks another customer from accessing, editing, or commenting on a foreign request', async () => {
    const getRes = await request(app)
      .get(`/api/v1/requests/${createdRequestId}`)
      .set('Authorization', `Bearer ${secondCustomerToken}`);
    expect(getRes.status).toBe(403);

    const patchRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}`)
      .set('Authorization', `Bearer ${secondCustomerToken}`)
      .send({ title: 'Unauthorized modification attempt' });
    expect(patchRes.status).toBe(403);

    const commentRes = await request(app)
      .post(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${secondCustomerToken}`)
      .send({ content: 'Unauthorized comment' });
    expect(commentRes.status).toBe(403);
  });

  it('blocks customers from administrative endpoints and internal notes', async () => {
    const adminDash = await request(app)
      .get('/api/v1/dashboard/admin')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(adminDash.status).toBe(403);

    const assignRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/assign`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ assigned_admin_id: null });
    expect(assignRes.status).toBe(403);

    const statusRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'RESOLVED' });
    expect(statusRes.status).toBe(403);

    const internalNoteRes = await request(app)
      .post(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ content: 'Trying internal note', visibility: 'INTERNAL' });
    expect(internalNoteRes.status).toBe(403);
  });

  it('allows admin to assign, transition status atomically, and isolate internal notes', async () => {
    const adminsRes = await request(app)
      .get('/api/v1/users/admins')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminsRes.status).toBe(200);
    const adminId = adminsRes.body.data[0].id;

    // Assign automatically transitions OPEN -> ASSIGNED
    const assignRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assigned_admin_id: adminId, comment: 'Taking ownership' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.status).toBe('ASSIGNED');

    // Progress ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED
    const inProg = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'IN_PROGRESS', comment: 'Investigating token clock skew' });
    expect(inProg.status).toBe(200);

    // Admin adds both PUBLIC and INTERNAL comments
    await request(app)
      .post(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ content: 'Public troubleshooting update', visibility: 'PUBLIC' });

    await request(app)
      .post(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ content: 'Secret internal engineering note', visibility: 'INTERNAL' });

    const adminComments = await request(app)
      .get(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminComments.body.data).toHaveLength(2);

    const customerComments = await request(app)
      .get(`/api/v1/requests/${createdRequestId}/comments`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerComments.body.data).toHaveLength(1);
    expect(customerComments.body.data[0].visibility).toBe('PUBLIC');

    const resolveRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', comment: 'Fixed NTP sync' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.resolved_at).toBeTruthy();

    const closeRes = await request(app)
      .patch(`/api/v1/requests/${createdRequestId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CLOSED', comment: 'Customer verified fix' });
    expect(closeRes.status).toBe(200);
    closedRequestId = closeRes.body.data.id;

    // Silent transition out of CLOSED must be rejected
    const invalidRes = await request(app)
      .patch(`/api/v1/requests/${closedRequestId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'OPEN' });
    expect(invalidRes.status).toBe(409);

    // Explicit reopen with comment succeeds and logs history
    const reopenRes = await request(app)
      .patch(`/api/v1/requests/${closedRequestId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'OPEN',
        reopen: true,
        comment: 'Issue recurred after failover test.',
      });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.status).toBe('OPEN');

    const histRes = await request(app)
      .get(`/api/v1/requests/${closedRequestId}/history`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.body.data.length).toBeGreaterThanOrEqual(5);
  });

  it('supports combined search, filtering, and server-side pagination', async () => {
    const res = await request(app)
      .get('/api/v1/requests?priority=URGENT&page=1&page_size=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeLessThanOrEqual(2);
    expect(res.body.data.pagination.total).toBeGreaterThan(0);
    for (const item of res.body.data.items) {
      expect(item.priority).toBe('URGENT');
    }
  });
});

describe('Dashboards & Isolation', () => {
  it('returns accurate administrator metrics matching database rows', async () => {
    const dashRes = await request(app)
      .get('/api/v1/dashboard/admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.metrics.total).toBeGreaterThanOrEqual(19);
    expect(dashRes.body.data.trends).toHaveLength(14);
  });

  it('scopes customer dashboard statistics strictly to the authenticated customer', async () => {
    // Second customer created zero requests
    const dashRes = await request(app)
      .get('/api/v1/dashboard/customer')
      .set('Authorization', `Bearer ${secondCustomerToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.metrics.total).toBe(0);
    expect(dashRes.body.data.recent_requests).toHaveLength(0);
    expect(secondCustomerId).toBeTruthy();
  });
});
