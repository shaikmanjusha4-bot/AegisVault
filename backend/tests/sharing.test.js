const request = require('supertest');
const { createApp } = require('../src/app');
const User = require('../src/models/User');

describe('Stage 3: Sharing, Permissions & Immediate Revocation', () => {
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

  async function registerUser(name, email) {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/register')
      .send({ name, email, password: 'SecurePassword123!' })
      .expect(201);
    return { agent, user: res.body.user };
  }

  async function uploadDoc(agent, title = 'Q4 Financials') {
    const res = await agent
      .post('/api/documents')
      .field('title', title)
      .attach('file', Buffer.from('Quarterly revenue: $10M', 'utf8'), {
        filename: 'q4.txt',
        contentType: 'text/plain',
      })
      .expect(201);
    return res.body.document;
  }

  test('enforces VIEW vs DOWNLOAD permissions and immediate revocation', async () => {
    const owner = await registerUser('Owner', 'owner-share@example.com');
    const viewer = await registerUser('Viewer', 'viewer-share@example.com');
    const doc = await uploadDoc(owner.agent);

    // 1. Grant VIEW permission
    const shareRes = await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: viewer.user.email, permission: 'VIEW' })
      .expect(200);
    expect(shareRes.body.share.permission).toBe('VIEW');

    // Viewer sees it in shared list
    const viewerList = await viewer.agent.get('/api/documents').expect(200);
    expect(viewerList.body.shared).toHaveLength(1);
    expect(viewerList.body.shared[0].accessLevel).toBe('VIEW');

    // Viewer can view, CANNOT download, CANNOT share/revoke/delete
    await viewer.agent.get(`/api/documents/${doc.id}/view`).expect(200);
    await viewer.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    await viewer.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: owner.user.email, permission: 'VIEW' })
      .expect(403);
    await viewer.agent.get(`/api/documents/${doc.id}/shares`).expect(403);
    await viewer.agent.delete(`/api/documents/${doc.id}`).expect(403);

    // 2. Upgrade to DOWNLOAD permission
    await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: viewer.user.email, permission: 'DOWNLOAD' })
      .expect(200);

    await viewer.agent.get(`/api/documents/${doc.id}/download`).expect(200);
    // Still cannot manage shares or delete
    await viewer.agent.delete(`/api/documents/${doc.id}`).expect(403);

    // 3. Immediate revocation
    await owner.agent
      .delete(`/api/documents/${doc.id}/shares/${viewer.user.id}`)
      .expect(200);

    // Reusing the exact same document ID and active session must fail immediately
    await viewer.agent.get(`/api/documents/${doc.id}`).expect(403);
    await viewer.agent.get(`/api/documents/${doc.id}/view`).expect(403);
    await viewer.agent.get(`/api/documents/${doc.id}/download`).expect(403);

    const afterRevokeList = await viewer.agent.get('/api/documents').expect(200);
    expect(afterRevokeList.body.shared).toHaveLength(0);
  });

  test('allows authorized admin to manage shares and delete documents', async () => {
    const owner = await registerUser('Doc Owner', 'docowner@example.com');
    const target = await registerUser('Target User', 'target@example.com');
    const admin = await registerUser('Admin User', 'admin@example.com');

    // Promote admin in DB (simulating server-side admin role)
    await User.updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });

    const doc = await uploadDoc(owner.agent, 'Compliance Policy');

    // Admin can share and revoke
    await admin.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: target.user.email, permission: 'VIEW' })
      .expect(200);

    await target.agent.get(`/api/documents/${doc.id}/view`).expect(200);

    await admin.agent
      .delete(`/api/documents/${doc.id}/shares/${target.user.id}`)
      .expect(200);

    await target.agent.get(`/api/documents/${doc.id}/view`).expect(403);

    // Admin can delete
    await admin.agent.delete(`/api/documents/${doc.id}`).expect(200);
    await owner.agent.get(`/api/documents/${doc.id}`).expect(404);
  });
});
