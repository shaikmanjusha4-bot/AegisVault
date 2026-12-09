# AegisVault — Private Document Vault & Audit Ledger

**Snovasys Fresher Hiring Challenge 2026**

AegisVault is a zero-trust, full-stack private document storage and sharing application. Every uploaded file is stored privately inside **MongoDB GridFS** (never exposed via public URLs), every request enforces **server-side database authorization**, access revocation takes effect **immediately**, and every security-relevant event is recorded in an **append-only, SHA-256 hash-chained audit log**.

---

## Tech Stack

- **Frontend:** React.js (Vite) + Tailwind CSS + Lucide Icons
- **Backend:** Node.js + Express.js
- **Database & File Storage:** MongoDB Atlas + MongoDB GridFS (`vault_files` bucket)
- **Authentication & Sessions:** `bcrypt` (cost factor 12) + `express-session` backed by `connect-mongo` (`HttpOnly`, `SameSite=Lax` cookies)
- **Security Middleware:** `helmet`, strict `cors`, `express-rate-limit`, `multer` MIME allowlist & 10 MB limit
- **Testing:** Jest + Supertest + `mongodb-memory-server`

---

## Project Structure

```text
d:\ageis_vault\
├── backend\
│   ├── src\
│   │   ├── config\
│   │   │   ├── db.js              # MongoDB Atlas connection & GridFSBucket helper
│   │   │   └── env.js             # Environment validation
│   │   ├── middleware\
│   │   │   ├── auth.js            # requireAuth (DB-backed) & requireRole
│   │   │   ├── errorHandler.js    # Centralized JSON error handler (no stack leaks)
│   │   │   └── upload.js          # Multer memory storage, 10MB limit, safe MIME allowlist
│   │   ├── models\
│   │   │   ├── AuditLog.js        # Append-only hash-chained audit schema (mutation hooks blocked)
│   │   │   ├── Document.js        # Document metadata + SHA-256 file checksum
│   │   │   ├── Share.js           # Per-(document, recipient) VIEW/DOWNLOAD permission state
│   │   │   └── User.js            # User model (passwordHash select: false)
│   │   ├── routes\
│   │   │   ├── audit.js           # Owner/admin audit log viewing & chain verification
│   │   │   ├── auth.js            # Register, login, logout, /me with session regeneration
│   │   │   ├── documents.js       # Upload, list, metadata, inline view, download, delete
│   │   │   └── shares.js          # Grant, list, and immediately revoke shares
│   │   ├── services\
│   │   │   ├── auditService.js    # Serialized SHA-256 hash-chain writer & verifier
│   │   │   └── permissionService.js # Fresh DB permission check on every request
│   │   ├── app.js                 # Express app factory
│   │   └── server.js              # Server startup entrypoint
│   ├── tests\
│   │   ├── setup.js               # Isolated in-memory MongoDB lifecycle
│   │   ├── auth.test.js           # Stage 1 authentication tests
│   │   ├── documents.test.js      # Stage 2 GridFS storage tests
│   │   ├── sharing.test.js        # Stage 3 sharing & revocation tests
│   │   └── security.test.js       # Stage 4 tests covering all 5 challenge guarantees
│   ├── .env.example
│   ├── jest.config.js
│   └── package.json
├── frontend\
│   ├── src\
│   │   ├── api\client.js          # Fetch API client with credentials: 'include'
│   │   ├── components\
│   │   │   ├── AuthView.jsx       # Emerald & warm-white login/registration UI
│   │   │   ├── AuditLogPanel.jsx  # Tamper-evident ledger & chain integrity banner
│   │   │   ├── DocumentCard.jsx   # Document card with permission badges
│   │   │   ├── Navbar.jsx         # Responsive navigation bar
│   │   │   ├── PreviewModal.jsx   # Authenticated Blob preview with immediate 403 handling
│   │   │   ├── ShareModal.jsx     # Share management & one-click revocation
│   │   │   └── UploadModal.jsx    # Private file upload modal
│   │   ├── pages\Dashboard.jsx    # Main vault dashboard
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── tailwind.config.js
│   ├── vite.config.js             # Proxies /api to backend :5000
│   └── package.json
├── README.md
├── THREATS.md
└── PROMPTS.md
```

---

## Five Security Guarantees

1. **Private Storage & No Public URLs:** Files are stored in MongoDB GridFS (`vault_files`) and streamed exclusively through authenticated Express endpoints (`/api/documents/:id/view` and `/api/documents/:id/download`). No static file directory or public URL exists.
2. **Server-Side Least Privilege (`VIEW` vs `DOWNLOAD`):** Every request resolves the user's current role and share record directly from MongoDB. A `VIEW`-only user receives `403 Forbidden` on `/download`.
3. **Immediate Access Revocation:** Revoking a share sets `isActive: false` in MongoDB immediately. Reusing an old document ID, direct `/view` or `/download` link, or active session returns `403 Forbidden`. All file responses send `Cache-Control: no-store, no-cache, must-revalidate, private`.
4. **Owner/Admin-Only Management:** Only the document owner or a server-configured `admin` can share, view shares, revoke access, delete documents, or inspect audit logs. Self-registration always assigns `role: 'user'`.
5. **Append-Only Hash-Chained Audit Logs:** Every entry computes `SHA-256(canonicalPayload + prevHash)`. Mongoose hooks block `update*` and `delete*` operations, and `verifyAuditChain()` detects any direct database tampering or sequence gap.

---

## Local Setup & Running

### 1. Configure Backend Environment

Create `backend/.env` from `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/aegisvault?retryWrites=true&w=majority
SESSION_SECRET=replace_with_a_long_random_secret_at_least_32_chars
ADMIN_EMAILS=
```

> **Tip:** To create an admin user for testing, add their email to `ADMIN_EMAILS` before registering that account.

### 2. Install & Run Tests (Backend)

```powershell
cd backend
npm install
npm test
```

### 3. Start Backend & Frontend

Terminal 1 (Backend API):
```powershell
cd backend
npm run dev
```

Terminal 2 (Frontend Vite):
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Deployment Checklist (MongoDB Atlas + Node + Static Frontend)

1. **MongoDB Atlas:** Create an M0/dedicated cluster, configure database user credentials, and allow your backend host's outbound IPs in Network Access.
2. **Backend (Render / Railway / Fly.io):**
   - Set `NODE_ENV=production`
   - Set `MONGODB_URI` to your Atlas connection string
   - Set `SESSION_SECRET` to a cryptographically random 64-char string
   - Set `CLIENT_ORIGIN` to your deployed frontend origin (e.g. `https://aegisvault.example.com`)
   - Note: `app.set('trust proxy', 1)` is enabled in production so `Secure` session cookies work behind HTTPS reverse proxies.
3. **Frontend (Vercel / Netlify / Same-Origin Proxy):**
   - Run `npm run build` in `frontend/`.
   - Configure `/api/*` rewrite/proxy to your backend URL so cookies remain first-party (`SameSite=Lax`).
