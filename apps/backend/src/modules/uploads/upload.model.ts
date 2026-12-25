import { Schema, model } from 'mongoose';
import { UPLOAD_KINDS } from '@apna-mart/shared-types';

const schema = new Schema({
  /** PENDING: link issued. READY: processed, not used yet. ATTACHED: in use. DELETING: safe to remove. */
  status: { type: String, enum: ['PENDING', 'READY', 'ATTACHED', 'DELETING'], default: 'PENDING', required: true },
  kind: { type: String, enum: UPLOAD_KINDS, required: true },
  entityId: { type: String, required: true },
  key: { type: String, required: true, unique: true },
  createdBy: Schema.Types.ObjectId,
}, { timestamps: true });
schema.index({ status: 1, updatedAt: 1 });
export const UploadModel = model('Upload', schema);
