const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');

describe('Stage 2: Private GridFS File Storage & Access Control', () => {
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

  async function registerAndLogin(name, email) {
    const agent = request.agent(app);
    await agent
      .post('/api/auth/register')
      .send({ name, email, password: 'SecurePassword123!' })
      .expect(201);
    return agent;
  }

  test('uploads a private file into GridFS, views/downloads as owner, and blocks strangers', async () => {
    const ownerAgent = await registerAndLogin('Owner One', 'owner1@example.com');
    const strangerAgent = await registerAndLogin('Stranger User', 'stranger@example.com');

    const fileContent = 'Confidential Snovasys AegisVault Document Payload';

    const uploadRes = await ownerAgent
      .post('/api/documents')
      .field('title', 'Secret Strategy')
      .field('description', 'Internal roadmap')
      .attach('file', Buffer.from(fileContent, 'utf8'), {
        filename: '../../evil-path/strategy.txt',
        contentType: 'text/plain',
      });

    expect(uploadRes.status).toBe(201);
    const doc = uploadRes.body.document;
    expect(doc.title).toBe('Secret Strategy');
    expect(doc.originalFilename).toBe('strategy.txt'); // Path traversal stripped
    expect(doc.accessLevel).toBe('OWNER');
    expect(doc.sha256Checksum).toHaveLength(64);

    // Owner lists documents
    const listRes = await ownerAgent.get('/api/documents').expect(200);
    expect(listRes.body.owned).toHaveLength(1);
    expect(listRes.body.owned[0].id).toBe(doc.id);

    // Owner can view and download with no-store & nosniff headers
    const viewRes = await ownerAgent.get(`/api/documents/${doc.id}/view`).expect(200);
    expect(viewRes.text).toBe(fileContent);
    expect(viewRes.headers['content-disposition']).toContain('inline');
    expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(viewRes.headers['cache-control']).toContain('no-store');

    const dlRes = await ownerAgent.get(`/api/documents/${doc.id}/download`).expect(200);
    expect(dlRes.text).toBe(fileContent);
    expect(dlRes.headers['content-disposition']).toContain('attachment');

    // Stranger is blocked from metadata, view, download, and delete
    await strangerAgent.get(`/api/documents/${doc.id}`).expect(403);
    await strangerAgent.get(`/api/documents/${doc.id}/view`).expect(403);
    await strangerAgent.get(`/api/documents/${doc.id}/download`).expect(403);
    await strangerAgent.delete(`/api/documents/${doc.id}`).expect(403);

    // Unauthenticated user gets 401
    await request(app).get(`/api/documents/${doc.id}/download`).expect(401);

    // Owner deletes document and verifies GridFS chunks are removed
    await ownerAgent.delete(`/api/documents/${doc.id}`).expect(200);
    await ownerAgent.get(`/api/documents/${doc.id}`).expect(404);

    const filesCount = await mongoose.connection.collection('vault_files.files').countDocuments();
    expect(filesCount).toBe(0);
  });

  test('rejects disallowed dangerous MIME types like HTML/SVG', async () => {
    const ownerAgent = await registerAndLogin('Owner Two', 'owner2@example.com');

    const res = await ownerAgent
      .post('/api/documents')
      .field('title', 'XSS Attempt')
      .attach('file', Buffer.from('<script>alert(1)</script>', 'utf8'), {
        filename: 'xss.html',
        contentType: 'text/html',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Unsupported file type');
  });
});
