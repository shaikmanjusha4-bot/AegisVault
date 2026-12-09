# Development Prompts & Honest Engineering Log (`PROMPTS.md`)

This log documents the staged development process of **AegisVault**, including design choices, issues caught during implementation, and how they were corrected.

---

## Stage-by-Stage Build Summary

1. **Stage 1 — Project Structure & Authentication Foundation**
   - Created separate `backend/` (Express + Mongoose + `connect-mongo` + `bcrypt`) and `frontend/` (React + Vite + Tailwind CSS) workspaces.
   - Enforced `HttpOnly`, `SameSite=Lax` sessions stored in MongoDB, `bcrypt` cost factor 12, `select: false` on `passwordHash`, `req.session.regenerate()` on login/register, and strict `typeof === 'string'` input checks to prevent NoSQL operator injection.
   - Verified with 4 Jest + Supertest cases in `backend/tests/auth.test.js`.

2. **Stage 2 — Private GridFS Storage**
   - Configured `GridFSBucket` (`vault_files`) in `backend/src/config/db.js` and `multer` memory storage in `backend/src/middleware/upload.js` with a 10 MB limit and strict safe-MIME allowlist.
   - Added orphan cleanup in `POST /api/documents` so if `Document.create()` fails after GridFS upload, the uploaded GridFS binary is deleted.
   - Added `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, and `Cache-Control: no-store, no-cache, must-revalidate, private` on `/view` and `/download`.
   - Verified with `backend/tests/documents.test.js`.

3. **Stage 3 — Sharing, Permissions & Immediate Revocation**
   - Built `Share` model with unique `(documentId, recipientId)` compound index and `isActive` flag.
   - Updated `permissionService.resolveDocumentAccess()` to query `Share` in MongoDB on every request so revocation is instantaneous.
   - Verified `VIEW` vs `DOWNLOAD`, immediate revocation, and owner/admin boundaries in `backend/tests/sharing.test.js`.

4. **Stage 4 — Append-Only Hash-Chained Audit Logs & Security Guarantees**
   - Implemented `AuditLog` with monotonic `sequence`, `prevHash`, `entryHash` (SHA-256), Mongoose mutation-blocking hooks, and `verifyAuditChain()`.
   - Added `backend/tests/security.test.js` covering all 5 challenge security guarantees plus direct DB tamper detection.

5. **Stage 5 — Frontend Dashboard (Emerald, Warm White & Subtle Gold)**
   - Built `AuthView`, `Dashboard`, `DocumentCard`, `UploadModal`, `ShareModal`, `PreviewModal`, and `AuditLogPanel`.

6. **Stage 6 — Documentation & Build Verification**
   - Authored `README.md`, `THREATS.md`, and `PROMPTS.md`, and verified backend tests + frontend production build.

---

## Honest Mistakes, Edge Cases Caught & Corrections

1. **Cross-Origin Frame & Cookie Friction Between Vite (`:5173`) and Express (`:5000`)**
   - *Initial issue:* Using `helmet()` defaults (`X-Frame-Options: SAMEORIGIN`) while pointing an `<iframe>` directly at `http://localhost:5000/api/documents/:id/view` from `http://localhost:5173` would block PDF previews and complicate `SameSite=Lax` cookie behavior; furthermore, an `<iframe>` cannot cleanly parse a JSON `403 Forbidden` response when a user is revoked mid-session.
   - *Correction:* Added a Vite dev proxy (`/api` -> `http://localhost:5000`) in `frontend/vite.config.js` AND updated `PreviewModal.jsx` to fetch `/api/documents/:id/view` using `fetch(..., { credentials: 'include' })`, checking `response.ok` first before creating an object URL (`URL.createObjectURL(blob)` with cleanup on unmount). Revoked users now immediately see a clean `"Access Denied"` message and the dashboard refreshes.

2. **Audit Log Ownership Visibility After Document Deletion**
   - *Initial design gap:* Filtering `GET /api/audit` for non-admin owners by querying currently existing documents (`Document.find({ ownerId: req.user.id })`) would hide all audit history—including the `DOC_DELETE` event itself—as soon as an owner deleted a document.
   - *Correction:* Added `documentOwnerId` directly onto `AuditLog` entries so owners retain read access to the full audit trail of their documents even after deletion, without exposing any other user's logs.

3. **Concurrent Audit Log Sequence Collisions**
   - *Design catch:* Computing `sequence = lastEntry.sequence + 1` in parallel requests can race and fail on the unique `sequence` index.
   - *Correction:* Serialized appends through an in-process Promise queue (`appendChainPromise`) in `auditService.js` combined with up to 5 retries on MongoDB duplicate-key errors (`code === 11000`).

4. **Admin Oversight Visibility in Dashboard**
   - *Initial gap:* `GET /api/documents` initially returned only `owned` and `shared` arrays, meaning an `admin` logged into the React UI could not view or manage other users' documents without guessing IDs.
   - *Correction:* Updated `GET /api/documents` to return `adminDocuments` (with `accessLevel: 'ADMIN'`) exclusively when `req.user.role === 'admin'`, and rendered an Admin Oversight section in `Dashboard.jsx` only for admin users.

5. **Environment Check (`mongod` Not Installed Locally)**
   - *Observation:* The local Windows machine has Node.js v24.12.0 and npm 11.6.2, but no local `mongod` service.
   - *Correction:* Used `mongodb-memory-server` in Jest (`backend/tests/setup.js`) so the full MongoDB + GridFS + `connect-mongo` + Jest + Supertest suite runs genuinely end-to-end without mocks, while `backend/src/server.js` connects directly to MongoDB Atlas via `MONGODB_URI` in `backend/.env`.
