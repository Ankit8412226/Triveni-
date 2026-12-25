import { Schema, model, type InferSchemaType } from 'mongoose';
import type { CategoryDto } from '@apna-mart/shared-types';
import { mediaUrl } from '../../services/storage';
import { iso } from '../../utils/helpers';

const schema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true },
  imageKey: { type: String, required: true },
  description: String,
  displayOrder: { type: Number, default: 0, required: true },
  isActive: { type: Boolean, default: true, required: true },
  archivedAt: Date,
}, { timestamps: true });
schema.index({ isActive: 1, displayOrder: 1 });
export type Category = InferSchemaType<typeof schema>;
export const CategoryModel = model('Category', schema);

export const toCategoryDto = async (c: Category & { _id: unknown }, productCount?: number): Promise<CategoryDto> => ({
  id: String(c._id), name: c.name, slug: c.slug, imageKey: c.imageKey, imageUrl: await mediaUrl(c.imageKey), description: c.description ?? undefined,
  displayOrder: c.displayOrder, isActive: c.isActive, archivedAt: iso(c.archivedAt), productCount,
});
