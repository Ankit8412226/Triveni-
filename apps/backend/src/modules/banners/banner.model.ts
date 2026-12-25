import { Schema, model, type InferSchemaType } from 'mongoose';
import { BANNER_LINK_TYPES, type BannerDto } from '@apna-mart/shared-types';
import { mediaUrl } from '../../services/storage';
import { iso } from '../../utils/helpers';

const schema = new Schema({
  title: { type: String, required: true }, subtitle: String, imageKey: { type: String, required: true }, buttonText: String,
  linkType: { type: String, enum: BANNER_LINK_TYPES, default: 'NONE', required: true }, linkId: Schema.Types.ObjectId,
  displayOrder: { type: Number, default: 0, required: true }, isActive: { type: Boolean, default: true, required: true },
  startDate: Date, endDate: Date, archivedAt: Date,
}, { timestamps: true });
schema.index({ isActive: 1, displayOrder: 1 });
export type Banner = InferSchemaType<typeof schema>;
export const BannerModel = model('Banner', schema);
export const toBannerDto = async (b: Banner & { _id: unknown }): Promise<BannerDto> => ({
  id: String(b._id), title: b.title, subtitle: b.subtitle ?? undefined, imageKey: b.imageKey, imageUrl: await mediaUrl(b.imageKey), buttonText: b.buttonText ?? undefined,
  linkType: b.linkType, linkId: b.linkId ? String(b.linkId) : undefined, displayOrder: b.displayOrder, isActive: b.isActive, startDate: iso(b.startDate), endDate: iso(b.endDate),
});
