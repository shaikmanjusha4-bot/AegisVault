const crypto = require('crypto');
const AuditLog = require('../models/AuditLog');

const GENESIS_HASH = '0'.repeat(64);

function computeEntryHash(payload) {
  const canonical = JSON.stringify({
    sequence: payload.sequence,
    timestamp: payload.timestamp,
    actorId: payload.actorId ? String(payload.actorId) : null,
    actorEmail: payload.actorEmail || 'anonymous',
    action: payload.action,
    documentId: payload.documentId ? String(payload.documentId) : null,
    documentOwnerId: payload.documentOwnerId ? String(payload.documentOwnerId) : null,
    documentTitle: payload.documentTitle || null,
    targetUserId: payload.targetUserId ? String(payload.targetUserId) : null,
    targetEmail: payload.targetEmail || null,
    outcome: payload.outcome,
    details: payload.details || '',
    ipAddress: payload.ipAddress || '',
    prevHash: payload.prevHash,
  });

  return crypto.createHash('sha256').update(canonical).digest('hex');
}

// Serialize writes in-process to avoid sequence collisions on concurrent requests
let appendChainPromise = Promise.resolve();

async function appendAuditLogInternal(event) {
  const maxRetries = 5;

  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const lastEntry = await AuditLog.findOne().sort({ sequence: -1 }).lean();
    const sequence = lastEntry ? lastEntry.sequence + 1 : 1;
    const prevHash = lastEntry ? lastEntry.entryHash : GENESIS_HASH;
    const timestamp = new Date().toISOString();

    const payload = {
      sequence,
      timestamp,
      actorId: event.actorId || null,
      actorEmail: event.actorEmail || 'anonymous',
      action: event.action,
      documentId: event.documentId || null,
      documentOwnerId: event.documentOwnerId || null,
      documentTitle: event.documentTitle || null,
      targetUserId: event.targetUserId || null,
      targetEmail: event.targetEmail || null,
      outcome: event.outcome,
      details: event.details || '',
      ipAddress: event.ipAddress || '',
      prevHash,
    };

    const entryHash = computeEntryHash(payload);

    try {
      const created = await AuditLog.create({
        ...payload,
        entryHash,
      });
      return created;
    } catch (err) {
      if (err.code === 11000 && attempt < maxRetries - 1) {
        continue;
      }
      throw err;
    }
  }

  throw new Error('Failed to append audit log after retries');
}

function appendAuditLog(event) {
  const run = appendChainPromise.then(() => appendAuditLogInternal(event));
  // Keep queue alive even if one append fails
  appendChainPromise = run.catch(() => {});
  return run;
}

/**
 * Verifies the entire hash chain from sequence 1 onward.
 * Detects any field tampering, hash mismatch, sequence gap, or deleted entry.
 */
async function verifyAuditChain() {
  const entries = await AuditLog.find().sort({ sequence: 1 }).lean();

  let expectedPrevHash = GENESIS_HASH;
  let expectedSequence = 1;

  for (const entry of entries) {
    if (entry.sequence !== expectedSequence) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: expectedSequence,
        reason: `Missing or out-of-order sequence: expected ${expectedSequence}, got ${entry.sequence}`,
      };
    }

    if (entry.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: entry.sequence,
        reason: `Broken hash link at sequence ${entry.sequence}: prevHash mismatch`,
      };
    }

    const recomputed = computeEntryHash(entry);
    if (recomputed !== entry.entryHash) {
      return {
        valid: false,
        totalEntries: entries.length,
        brokenAtSequence: entry.sequence,
        reason: `Tampered payload detected at sequence ${entry.sequence}: entryHash mismatch`,
      };
    }

    expectedPrevHash = entry.entryHash;
    expectedSequence += 1;
  }

  return {
    valid: true,
    totalEntries: entries.length,
    headHash: entries.length > 0 ? entries[entries.length - 1].entryHash : GENESIS_HASH,
  };
}

module.exports = {
  GENESIS_HASH,
  computeEntryHash,
  appendAuditLog,
  verifyAuditChain,
};
