import { z } from 'zod';
import { adminProductListQuery, bulkStatusBody, idParams, productBody, productListQuery, productPatch, statusBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { badRequest, notFound } from '../../utils/errors';
import { contains, defined, uniqueSlug } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { CategoryModel } from '../categories/category.model';
import { attach, release, requireUpload, reservedId } from '../uploads/upload.service';
import { ProductModel, toProductDto } from './product.model';
import { activeCategoryIds, listAdminProducts, listPublicProducts, sellableProducts } from './product.service';

const requireCategory = async (id: string) => { if (!(await CategoryModel.exists({ _id: id, archivedAt: null }))) throw badRequest('UNKNOWN_CATEGORY', 'Choose an existing category'); };

export const productModule = new ApiModule('/products', 'Products')
  .route('get', '', { summary: 'List products', access: 'public', query: productListQuery }, ({ query }) => listPublicProducts(query))
  .route('get', '/featured', { summary: 'Featured products', access: 'public', query: productListQuery }, ({ query }) => listPublicProducts({ ...query, featured: true }))
  .route('get', '/popular', { summary: 'Popular products', access: 'public', query: productListQuery }, ({ query }) => listPublicProducts({ ...query, popular: true }))
  .route('get', '/search', { summary: 'Search by English or Hindi name', access: 'public', query: productListQuery }, ({ query }) => listPublicProducts(query))
  .route('get', '/suggestions', { summary: 'Search suggestions', access: 'public', query: z.object({ q: z.string().trim().min(1).max(80) }) }, async ({ query }) =>
    (await ProductModel.find({ isActive: true, archivedAt: null, categoryId: { $in: await activeCategoryIds() }, $or: [{ name: contains(query.q) }, { searchKeywords: contains(query.q) }] }).sort({ displayOrder: 1 }).limit(8).select('name').lean())
      .map((p) => ({ id: String(p._id), name: p.name })))
  .route('get', '/:id', { summary: 'Product details', access: 'public', params: idParams }, async ({ params }) => {
    const p = (await sellableProducts([params.id])).get(params.id.toLowerCase());
    if (!p) throw notFound('Product');
    return toProductDto(p);
  });

export const adminProductModule = new ApiModule('/admin/products', 'Admin: products')
  .route('get', '', { summary: 'List products', access: 'ADMIN', query: adminProductListQuery }, ({ query }) => listAdminProducts(query))
  .route('post', '', { summary: 'Create a product', access: 'ADMIN', body: productBody, status: 201 }, async ({ user, body }) => {
    await requireCategory(body.categoryId);
    const upload = await requireUpload(body.imageKey, 'products');
    const p = await ProductModel.create({ ...body, _id: reservedId(upload), slug: await uniqueSlug(body.name, (slug) => ProductModel.exists({ slug })) });
    await attach(body.imageKey);
    await audit(user.id, 'CREATE', 'product', p._id);
    return toProductDto(p.toObject());
  })
  .route('patch', '/bulk-status', { summary: 'Activate or deactivate several products', access: 'ADMIN', body: bulkStatusBody }, async ({ user, body }) => {
    const r = await ProductModel.updateMany({ _id: { $in: body.ids }, archivedAt: null }, { isActive: body.isActive });
    await audit(user.id, body.isActive ? 'BULK_ACTIVATE' : 'BULK_DEACTIVATE', 'product', undefined, { ids: body.ids });
    return { matched: r.matchedCount, modified: r.modifiedCount };
  })
  .route('get', '/:id', { summary: 'Product details', access: 'ADMIN', params: idParams }, async ({ params }) => {
    const p = await ProductModel.findById(params.id).lean();
    if (!p) throw notFound('Product');
    return toProductDto(p);
  })
  .route('patch', '/:id', { summary: 'Edit a product', access: 'ADMIN', params: idParams, body: productPatch }, async ({ user, params, body }) => {
    if (body.categoryId) await requireCategory(body.categoryId);
    if (body.imageKey) await requireUpload(body.imageKey, 'products');
    const before = await ProductModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, { $set: defined(body), ...('description' in body && !body.description && { $unset: { description: 1 } }) }).lean();
    if (!before) throw notFound('Product');
    if (body.imageKey && body.imageKey !== before.imageKey) { await attach(body.imageKey); await release(before.imageKey); }
    const priceChanged = body.priceInPaise !== undefined && body.priceInPaise !== before.priceInPaise;
    await audit(user.id, 'UPDATE', 'product', params.id, { fields: Object.keys(defined(body)), ...(priceChanged && { price: [before.priceInPaise, body.priceInPaise] }) });
    return toProductDto((await ProductModel.findById(params.id).lean())!);
  })
  .route('patch', '/:id/status', { summary: 'Activate or deactivate a product', access: 'ADMIN', params: idParams, body: statusBody }, async ({ user, params, body }) => {
    const p = await ProductModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, body, { returnDocument: 'after' }).lean();
    if (!p) throw notFound('Product');
    await audit(user.id, body.isActive ? 'ACTIVATE' : 'DEACTIVATE', 'product', params.id);
    return toProductDto(p);
  })
  .route('delete', '/:id', { summary: 'Archive a product (past orders are unaffected)', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    const p = await ProductModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, { archivedAt: new Date(), isActive: false }).lean();
    if (!p) throw notFound('Product');
    await audit(user.id, 'ARCHIVE', 'product', params.id);
  });
