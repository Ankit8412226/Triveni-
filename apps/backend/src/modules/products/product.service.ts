import type { QueryFilter, SortOrder, Types } from 'mongoose';
import type { z } from 'zod';
import type { adminProductListQuery, productListQuery } from '@apna-mart/validation';
import { Page, contains, skipOf } from '../../utils/helpers';
import { CategoryModel } from '../categories/category.model';
import { ProductModel, toProductDto, type Product } from './product.model';

export const activeCategoryIds = async () => (await CategoryModel.find({ isActive: true, archivedAt: null }).select('_id').lean()).map((c) => c._id);
const textFilter = (q?: string): QueryFilter<Product> => (q ? { $or: [{ name: contains(q) }, { searchKeywords: contains(q) }] } : {});

const PUBLIC_SORT: Record<string, Record<string, SortOrder>> = {
  default: { displayOrder: 1, name: 1, _id: 1 }, price_asc: { priceInPaise: 1, _id: 1 }, price_desc: { priceInPaise: -1, _id: 1 }, name: { name: 1, _id: 1 },
};

/** Only active products inside active categories are ever visible to customers. */
export async function listPublicProducts(q: z.output<typeof productListQuery>) {
  const categories = (await activeCategoryIds()).filter((id) => !q.categoryId || String(id) === q.categoryId);
  const filter: QueryFilter<Product> = {
    isActive: true, archivedAt: null, categoryId: { $in: categories }, ...textFilter(q.q),
    ...(q.featured !== undefined && { isFeatured: q.featured }), ...(q.popular !== undefined && { isPopular: q.popular }),
  };
  const [rows, total] = await Promise.all([ProductModel.find(filter).sort(PUBLIC_SORT[q.sort]).skip(skipOf(q)).limit(q.limit).lean(), ProductModel.countDocuments(filter)]);
  return new Page(await Promise.all(rows.map((p) => toProductDto(p))), total, q);
}

export async function listAdminProducts(q: z.output<typeof adminProductListQuery>) {
  const filter: QueryFilter<Product> = {
    archivedAt: q.archived ? { $ne: null } : null, ...textFilter(q.q),
    ...(q.categoryId && { categoryId: q.categoryId }), ...(q.isActive !== undefined && { isActive: q.isActive }),
  };
  const sort: Record<string, SortOrder> = { [q.sort.replace('-', '')]: q.sort.startsWith('-') ? -1 : 1, _id: 1 };
  const [rows, total, categories] = await Promise.all([
    ProductModel.find(filter).sort(sort).skip(skipOf(q)).limit(q.limit).lean(), ProductModel.countDocuments(filter), CategoryModel.find().select('name').lean(),
  ]);
  const names = new Map(categories.map((c) => [String(c._id), c.name]));
  return new Page(await Promise.all(rows.map((p) => toProductDto(p, names.get(String(p.categoryId))))), total, q);
}

/** Current sellable products among the given ids: the only source of prices for carts and orders. */
export async function sellableProducts(ids: (string | Types.ObjectId)[]) {
  if (!ids.length) return new Map<string, Product & { _id: unknown }>();
  const rows = await ProductModel.find({ _id: { $in: ids }, isActive: true, archivedAt: null, categoryId: { $in: await activeCategoryIds() } }).lean();
  return new Map(rows.map((p) => [String(p._id), p as Product & { _id: unknown }]));
}
