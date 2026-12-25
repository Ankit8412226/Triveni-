import { Schema, model, type InferSchemaType } from 'mongoose';
import { PRODUCT_UNITS, type ProductDto } from '@apna-mart/shared-types';
import { mediaUrl } from '../../services/storage';
import { iso } from '../../utils/helpers';

const schema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true },
  categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  imageKey: { type: String, required: true },
  description: String,
  searchKeywords: { type: [String], default: [] },
  priceInPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
  unit: { type: String, enum: PRODUCT_UNITS, required: true },
  unitValue: { type: Number, required: true, min: 0 },
  isActive: { type: Boolean, default: true, required: true },
  isFeatured: { type: Boolean, default: false, required: true },
  isPopular: { type: Boolean, default: false, required: true },
  displayOrder: { type: Number, default: 0, required: true },
  archivedAt: Date,
}, { timestamps: true });
schema.index({ categoryId: 1, isActive: 1, displayOrder: 1 });
schema.index({ isActive: 1, isFeatured: 1, displayOrder: 1 });
schema.index({ isActive: 1, isPopular: 1, displayOrder: 1 });
export type Product = InferSchemaType<typeof schema>;
export const ProductModel = model('Product', schema);

export const toProductDto = async (p: Product & { _id: unknown }, categoryName?: string): Promise<ProductDto> => ({
  id: String(p._id), name: p.name, slug: p.slug, categoryId: String(p.categoryId), categoryName, imageKey: p.imageKey, imageUrl: await mediaUrl(p.imageKey),
  description: p.description ?? undefined, searchKeywords: p.searchKeywords, priceInPaise: p.priceInPaise, unit: p.unit, unitValue: p.unitValue,
  isActive: p.isActive, isFeatured: p.isFeatured, isPopular: p.isPopular, displayOrder: p.displayOrder, archivedAt: iso(p.archivedAt), createdAt: iso(p.createdAt)!,
});
