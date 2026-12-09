const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const User = require('../src/models/User');

describe('Stage 1: Authentication & Session Security', () => {
  let app;
  let sessionStore;

  beforeAll(() => {
    const created = createApp();
    app = created.app;
    sessionStore = created.sessionStore;
  });

  afterAll(async () => {
    if (sessionStore && typeof sessionStore.close === 'function') {
      await sessionStore.close();
    }
  });

  test('registers a new user with bcrypt-hashed password and sets HttpOnly session cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Alice Vance',
        email: 'Alice@Example.com',
        password: 'StrongPassword123!',
        role: 'admin', // Attempt privilege escalation via body
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Alice Vance',
      email: 'alice@example.com',
      role: 'user', // Must ignore client-supplied role
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies.some((c) => c.startsWith('aegis.sid=') && c.includes('HttpOnly'))).toBe(true);

    const dbUser = await User.findOne({ email: 'alice@example.com' }).select('+passwordHash');
    expect(dbUser).not.toBeNull();
    expect(dbUser.passwordHash).not.toBe('StrongPassword123!');
    expect(dbUser.passwordHash.startsWith('$2b$12$')).toBe(true);
  });

  test('prevents duplicate email registration and NoSQL operator injection', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'Password123!' })
      .expect(201);

    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob2', email: 'BOB@example.com', password: 'Password123!' });
    expect(dup.status).toBe(409);

    const inj = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(inj.status).toBe(400);
  });

  test('authenticates valid user, rejects invalid password, and destroys session on logout', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Carol', email: 'carol@example.com', password: 'MySecretPassword9' })
      .expect(201);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'carol@example.com', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    const agent = request.agent(app);
    const goodLogin = await agent
      .post('/api/auth/login')
      .send({ email: 'carol@example.com', password: 'MySecretPassword9' });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user.email).toBe('carol@example.com');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('carol@example.com');

    // Verify session exists in MongoDB sessions collection
    const sessionCount = await mongoose.connection.collection('sessions').countDocuments();
    expect(sessionCount).toBeGreaterThanOrEqual(1);

    await agent.post('/api/auth/logout').expect(200);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  test('blocks unauthenticated access to /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
