const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const AuditLog = require('../src/models/AuditLog');
const { verifyAuditChain, GENESIS_HASH } = require('../src/services/auditService');

describe('Stage 4: Five Challenge Security Guarantees & Tamper-Evident Audit Logs', () => {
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
      .send({ name, email, password: 'StrongPassword123!' })
      .expect(201);
    return { agent, user: res.body.user };
  }

  async function uploadSampleDoc(agent, title = 'Confidential Contract') {
    const res = await agent
      .post('/api/documents')
      .field('title', title)
      .attach('file', Buffer.from('Top secret contract bytes', 'utf8'), {
        filename: 'contract.txt',
        contentType: 'text/plain',
      })
      .expect(201);
    return res.body.document;
  }

  test('Guarantee 1: Private storage with no public URLs and unauthenticated denial', async () => {
    const owner = await registerUser('Owner G1', 'g1-owner@example.com');
    const doc = await uploadSampleDoc(owner.agent, 'Private G1');

    // Response must never contain a public file URL or internal gridfsFileId leak
    expect(doc.publicUrl).toBeUndefined();
    expect(doc.url).toBeUndefined();
    expect(doc.gridfsFileId).toBeUndefined();

    // Unauthenticated callers must be rejected on every protected endpoint
    await request(app).get('/api/documents').expect(401);
    await request(app).get(`/api/documents/${doc.id}`).expect(401);
    await request(app).get(`/api/documents/${doc.id}/view`).expect(401);
    await request(app).get(`/api/documents/${doc.id}/download`).expect(401);
    await request(app).get(`/api/documents/${doc.id}/shares`).expect(401);
    await request(app).get('/api/audit').expect(401);
    await request(app).get(`/api/audit/documents/${doc.id}`).expect(401);
  });

  test('Guarantee 2: Server-side VIEW vs DOWNLOAD enforcement (least privilege)', async () => {
    const owner = await registerUser('Owner G2', 'g2-owner@example.com');
    const viewer = await registerUser('Viewer G2', 'g2-viewer@example.com');
    const stranger = await registerUser('Stranger G2', 'g2-stranger@example.com');
    const doc = await uploadSampleDoc(owner.agent, 'Least Privilege Doc');

    await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: viewer.user.email, permission: 'VIEW' })
      .expect(200);

    // VIEW user can view inline, but is strictly denied download
    await viewer.agent.get(`/api/documents/${doc.id}/view`).expect(200);
    await viewer.agent.get(`/api/documents/${doc.id}/download`).expect(403);

    // Stranger has zero access
    await stranger.agent.get(`/api/documents/${doc.id}`).expect(403);
    await stranger.agent.get(`/api/documents/${doc.id}/view`).expect(403);
    await stranger.agent.get(`/api/documents/${doc.id}/download`).expect(403);
  });

  test('Guarantee 3: Immediate access revocation denies reused document IDs and links', async () => {
    const owner = await registerUser('Owner G3', 'g3-owner@example.com');
    const recipient = await registerUser('Recipient G3', 'g3-recipient@example.com');
    const doc = await uploadSampleDoc(owner.agent, 'Revocation Target');

    await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: recipient.user.email, permission: 'DOWNLOAD' })
      .expect(200);

    const viewUrl = `/api/documents/${doc.id}/view`;
    const downloadUrl = `/api/documents/${doc.id}/download`;

    // Works before revocation and enforces no-store cache control
    const beforeView = await recipient.agent.get(viewUrl).expect(200);
    expect(beforeView.headers['cache-control']).toContain('no-store');
    await recipient.agent.get(downloadUrl).expect(200);

    // Owner revokes access
    await owner.agent
      .delete(`/api/documents/${doc.id}/shares/${recipient.user.id}`)
      .expect(200);

    // Reusing the exact same URLs, document ID, and active session must immediately return 403
    await recipient.agent.get(`/api/documents/${doc.id}`).expect(403);
    await recipient.agent.get(viewUrl).expect(403);
    await recipient.agent.get(downloadUrl).expect(403);
  });

  test('Guarantee 4: Only owners or authorized admins can share, revoke, delete, or view audit logs', async () => {
    const owner = await registerUser('Owner G4', 'g4-owner@example.com');
    const downloader = await registerUser('Downloader G4', 'g4-dl@example.com');
    const outsider = await registerUser('Outsider G4', 'g4-out@example.com');
    const admin = await registerUser('Admin G4', 'g4-admin@example.com');
    await User.updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });

    const doc = await uploadSampleDoc(owner.agent, 'Admin & Owner Only');

    await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: downloader.user.email, permission: 'DOWNLOAD' })
      .expect(200);

    // Even a user with DOWNLOAD permission cannot share, list shares, revoke, delete, or view doc audit logs
    await downloader.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: outsider.user.email, permission: 'VIEW' })
      .expect(403);
    await downloader.agent.get(`/api/documents/${doc.id}/shares`).expect(403);
    await downloader.agent
      .delete(`/api/documents/${doc.id}/shares/${downloader.user.id}`)
      .expect(403);
    await downloader.agent.delete(`/api/documents/${doc.id}`).expect(403);
    await downloader.agent.get(`/api/audit/documents/${doc.id}`).expect(403);

    // Outsider cannot see owner's logs via /api/audit
    const outsiderAudit = await outsider.agent.get('/api/audit').expect(200);
    expect(outsiderAudit.body.logs).toHaveLength(0);

    // Owner and Admin CAN view document audit logs
    const ownerAudit = await owner.agent.get(`/api/audit/documents/${doc.id}`).expect(200);
    expect(ownerAudit.body.logs.length).toBeGreaterThanOrEqual(2);
    expect(ownerAudit.body.integrity.valid).toBe(true);

    const adminAudit = await admin.agent.get(`/api/audit/documents/${doc.id}`).expect(200);
    expect(adminAudit.body.integrity.valid).toBe(true);
  });

  test('Guarantee 5: Append-only, hash-chained audit logs detect tampering and block mutations', async () => {
    const owner = await registerUser('Owner G5', 'g5-owner@example.com');
    const recipient = await registerUser('Recipient G5', 'g5-rec@example.com');
    const doc = await uploadSampleDoc(owner.agent, 'Audit Chain Doc');

    await owner.agent
      .post(`/api/documents/${doc.id}/shares`)
      .send({ email: recipient.user.email, permission: 'VIEW' })
      .expect(200);

    await recipient.agent.get(`/api/documents/${doc.id}/view`).expect(200);
    await recipient.agent.get(`/api/documents/${doc.id}/download`).expect(403); // triggers DOC_ACCESS_DENIED

    // Verify valid hash chain linking genesis -> ... -> head
    const entries = await AuditLog.find().sort({ sequence: 1 }).lean();
    expect(entries.length).toBeGreaterThanOrEqual(5);
    expect(entries[0].prevHash).toBe(GENESIS_HASH);
    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i].prevHash).toBe(entries[i - 1].entryHash);
    }

    const validResult = await verifyAuditChain();
    expect(validResult.valid).toBe(true);

    // Mongoose-level mutation attempts must throw
    await expect(
      AuditLog.updateOne({ sequence: 1 }, { $set: { details: 'tampered' } })
    ).rejects.toThrow('append-only');
    await expect(AuditLog.deleteOne({ sequence: 1 })).rejects.toThrow('append-only');

    // Simulate direct database-level tampering on entry #2
    await mongoose.connection
      .collection('auditlogs')
      .updateOne({ sequence: 2 }, { $set: { details: 'forged entry' } });

    const tamperedResult = await verifyAuditChain();
    expect(tamperedResult.valid).toBe(false);
    expect(tamperedResult.brokenAtSequence).toBe(2);
    expect(tamperedResult.reason).toContain('Tampered payload detected');
  });
});
