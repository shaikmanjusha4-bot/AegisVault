# Threat Model — AegisVault (`THREATS.md`)

This document outlines the primary security threats considered in **AegisVault**, the controls implemented to mitigate them, and the verification tests that prove each control works.

---

## 1. Broken Object Level Authorization (BOLA / IDOR)

- **Threat:** An authenticated attacker guesses or reuses another user's document ID (`GET /api/documents/:id/view`, `/download`, or `DELETE /api/documents/:id`) to read or destroy private files.
- **Mitigation:**
  - Every document and share route calls `resolveDocumentAccess(documentId, req.user)` on the server, querying MongoDB for document ownership (`ownerId`), server-side role (`admin`), or an active `Share` record (`isActive: true`).
  - Frontend visibility checks are treated strictly as UI convenience, never security boundaries.
- **Verification:** `tests/documents.test.js` and `tests/security.test.js` (Guarantees 1 & 2).

## 2. Stale Access / Revoked Link Reuse

- **Threat:** A user whose access was revoked reuses a previously saved `/view` or `/download` link, keeps an open browser session, or relies on browser HTTP caching to continue reading a confidential file.
- **Mitigation:**
  - Revocation updates `Share.isActive = false` immediately in MongoDB.
  - Permissions are **never** cached inside session cookies or JWTs; every request re-queries MongoDB.
  - All GridFS streaming responses include `Cache-Control: no-store, no-cache, must-revalidate, private` and `Pragma: no-cache` so browsers and intermediaries do not cache sensitive documents.
- **Verification:** `tests/sharing.test.js` and `tests/security.test.js` (Guarantee 3).

## 3. Privilege Escalation & Unauthorized Sharing/Deletion

- **Threat:**
  - A user submits `role: "admin"` during registration (`POST /api/auth/register`).
  - A recipient with `VIEW` permission calls `/download` directly via API.
  - A recipient with `DOWNLOAD` permission attempts to re-share, revoke other users, delete the document, or read audit logs.
- **Mitigation:**
  - Registration ignores any `role` field in `req.body` and assigns `'user'` (unless the email is explicitly listed in server-side `ADMIN_EMAILS` env config).
  - `/download` explicitly checks `canDownload(accessLevel)` (`OWNER`, `ADMIN`, `DOWNLOAD` only).
  - `/shares`, `DELETE /api/documents/:id`, and `/api/audit/documents/:id` explicitly check `canManageSharesOrDelete(accessLevel)` (`OWNER` or `ADMIN` only).
- **Verification:** `tests/auth.test.js`, `tests/sharing.test.js`, and `tests/security.test.js` (Guarantees 2 & 4).

## 4. Public File URL Exposure & Stored XSS via Uploaded Files

- **Threat:**
  - Uploaded files are saved in a public `uploads/` folder or S3 bucket with predictable URLs.
  - An attacker uploads an `.html` or `.svg` file containing `<script>` tags and tricks a user into viewing it inline.
- **Mitigation:**
  - Files are stored exclusively in MongoDB GridFS (`vault_files`) with zero static file serving and zero public URLs.
  - Upload middleware enforces a strict MIME allowlist (excluding `text/html`, `image/svg+xml`, and executables), a 10 MB size cap, and path-traversal filename sanitization (`path.basename` + character stripping).
  - Streaming responses set `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`.
- **Verification:** `tests/documents.test.js` (MIME rejection, path sanitization, `nosniff` header).

## 5. Session Hijacking, Session Fixation & Brute-Force Attacks

- **Threat:**
  - Attacker steals session token via XSS (`document.cookie`) or fixes a session ID before login.
  - Attacker brute-forces login passwords or submits NoSQL operator payloads (`{ "$ne": null }`).
- **Mitigation:**
  - Sessions use `HttpOnly`, `SameSite=Lax`, and `Secure` (in production) cookies backed by `connect-mongo` in MongoDB.
  - `req.session.regenerate()` is called on both registration and login to prevent session fixation, and `req.session.destroy()` clears server state on logout.
  - Passwords are hashed with `bcrypt` (12 salt rounds), `passwordHash` has `select: false`, inputs undergo strict `typeof === 'string'` validation, and `/api/auth` routes are rate-limited (`express-rate-limit`).
- **Verification:** `tests/auth.test.js`.

## 6. Audit Log Tampering & Repudiation

- **Threat:** A compromised insider or attacker modifies or deletes audit log entries to hide unauthorized downloads or failed access attempts.
- **Mitigation:**
  - Each `AuditLog` entry contains a strictly monotonic `sequence`, ISO timestamp, actor/target/document fields, `prevHash`, and `entryHash = SHA-256(canonicalPayload)`.
  - Appends are serialized in-process with duplicate-sequence retry handling so the chain stays unbroken under concurrent requests.
  - Mongoose pre-hooks reject `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, `deleteMany`, `findOneAndDelete`, etc., and no mutation endpoints exist.
  - `verifyAuditChain()` walks every entry from `GENESIS_HASH` (`'0'.repeat(64)`) to the head and reports the exact broken sequence number if any record was modified or deleted directly in MongoDB.
- **Verification:** `tests/security.test.js` (Guarantee 5).
