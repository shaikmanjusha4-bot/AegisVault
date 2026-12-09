const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Document title is required'],
      trim: true,
      minlength: [1, 'Title cannot be empty'],
      maxlength: [150, 'Title cannot exceed 150 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    gridfsFileId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    sha256Checksum: {
      type: String,
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

documentSchema.methods.toSafeJSON = function toSafeJSON(accessLevel = null) {
  return {
    id: this._id.toString(),
    title: this.title,
    description: this.description,
    originalFilename: this.originalFilename,
    mimeType: this.mimeType,
    sizeBytes: this.sizeBytes,
    sha256Checksum: this.sha256Checksum,
    ownerId: this.ownerId && this.ownerId._id ? this.ownerId._id.toString() : this.ownerId.toString(),
    owner:
      this.ownerId && this.ownerId.email
        ? {
            id: this.ownerId._id.toString(),
            name: this.ownerId.name,
            email: this.ownerId.email,
          }
        : undefined,
    accessLevel,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Document', documentSchema);
