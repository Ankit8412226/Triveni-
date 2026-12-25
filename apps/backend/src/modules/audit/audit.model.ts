import { Schema, model, type Types } from 'mongoose';
import { logger } from '../../config/logger';

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  action: { type: String, required: true },
  entity: { type: String, required: true },
  entityId: String,
  meta: Schema.Types.Mixed,
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ createdAt: -1 });
schema.index({ entity: 1, entityId: 1 });
export const AuditLogModel = model('AuditLog', schema);

/** Record of an admin action. Pass field names in meta, never passwords or customer details. */
export async function audit(userId: string, action: string, entity: string, entityId?: string | Types.ObjectId, meta?: Record<string, unknown>): Promise<void> {
  await AuditLogModel.create({ userId, action, entity, entityId: entityId && String(entityId), meta }).catch((err) => logger.error({ err, action }, 'Could not write audit log'));
}
