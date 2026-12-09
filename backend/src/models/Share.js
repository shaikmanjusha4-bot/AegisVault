const mongoose = require('mongoose');

const shareSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    grantedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    permission: {
      type: String,
      enum: ['VIEW', 'DOWNLOAD'],
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// One share record per (document, recipient) pair so updates/revocations are atomic
shareSchema.index({ documentId: 1, recipientId: 1 }, { unique: true });

shareSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    documentId: this.documentId.toString(),
    recipient:
      this.recipientId && this.recipientId.email
        ? {
            id: this.recipientId._id.toString(),
            name: this.recipientId.name,
            email: this.recipientId.email,
          }
        : { id: this.recipientId.toString() },
    permission: this.permission,
    isActive: this.isActive,
    revokedAt: this.revokedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Share', shareSchema);
