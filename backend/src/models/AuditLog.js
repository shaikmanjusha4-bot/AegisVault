const mongoose = require('mongoose');

const AUDIT_ACTIONS = [
  'AUTH_REGISTER',
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOGOUT',
  'DOC_UPLOAD',
  'DOC_VIEW',
  'DOC_DOWNLOAD',
  'DOC_DELETE',
  'DOC_ACCESS_DENIED',
  'SHARE_GRANT',
  'SHARE_REVOKE',
  'SHARE_DENIED',
];

const auditLogSchema = new mongoose.Schema(
  {
    sequence: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    timestamp: {
      type: String,
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    actorEmail: {
      type: String,
      required: true,
      default: 'anonymous',
    },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
      index: true,
    },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
      index: true,
    },
    documentOwnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    documentTitle: {
      type: String,
      default: null,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    targetEmail: {
      type: String,
      default: null,
    },
    outcome: {
      type: String,
      enum: ['SUCCESS', 'DENIED', 'FAILURE'],
      required: true,
    },
    details: {
      type: String,
      default: '',
    },
    ipAddress: {
      type: String,
      default: '',
    },
    prevHash: {
      type: String,
      required: true,
    },
    entryHash: {
      type: String,
      required: true,
      unique: true,
    },
  },
  {
    versionKey: false,
  }
);

// Enforce append-only semantics at the ODM layer
const IMMUTABLE_OPERATIONS = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'findByIdAndDelete',
  'findByIdAndUpdate',
];

IMMUTABLE_OPERATIONS.forEach((op) => {
  auditLogSchema.pre(op, function blockMutation(next) {
    next(new Error('Audit logs are append-only and cannot be modified or deleted'));
  });
});

auditLogSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    sequence: this.sequence,
    timestamp: this.timestamp,
    actorId: this.actorId ? this.actorId.toString() : null,
    actorEmail: this.actorEmail,
    action: this.action,
    documentId: this.documentId ? this.documentId.toString() : null,
    documentOwnerId: this.documentOwnerId ? this.documentOwnerId.toString() : null,
    documentTitle: this.documentTitle,
    targetUserId: this.targetUserId ? this.targetUserId.toString() : null,
    targetEmail: this.targetEmail,
    outcome: this.outcome,
    details: this.details,
    ipAddress: this.ipAddress,
    prevHash: this.prevHash,
    entryHash: this.entryHash,
  };
};

module.exports = mongoose.model('AuditLog', auditLogSchema);
module.exports.AUDIT_ACTIONS = AUDIT_ACTIONS;
