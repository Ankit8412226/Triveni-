import { archiveCategoryQuery, categoryBody, categoryPatch, idParams, productListQuery, statusBody } from '@apna-mart/validation';
import { inTransaction } from '../../config/db';
import { ApiModule } from '../../utils/api-module';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { defined, uniqueSlug } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { ProductModel } from '../products/product.model';
import { listPublicProducts } from '../products/product.service';
import { attach, release, requireUpload, reservedId } from '../uploads/upload.service';
import { CategoryModel, toCategoryDto } from './category.model';

const VISIBLE = { isActive: true, archivedAt: null };
const slugTaken = (slug: string) => CategoryModel.exists({ slug });

export const categoryModule = new ApiModule('/categories', 'Categories')
  .route('get', '', { summary: 'List active categories', access: 'public' }, async () => Promise.all((await CategoryModel.find(VISIBLE).sort({ displayOrder: 1, name: 1 }).lean()).map((c) => toCategoryDto(c))))
  .route('get', '/:id', { summary: 'Get a category', access: 'public', params: idParams }, async ({ params }) => {
    const c = await CategoryModel.findOne({ _id: params.id, ...VISIBLE }).lean();
    if (!c) throw notFound('Category');
    return toCategoryDto(c);
  })
  .route('get', '/:id/products', { summary: 'List active products in a category', access: 'public', params: idParams, query: productListQuery }, ({ params, query }) => listPublicProducts({ ...query, categoryId: params.id }));

export const adminCategoryModule = new ApiModule('/admin/categories', 'Admin: categories')
  .route('get', '', { summary: 'List categories with product counts', access: 'ADMIN' }, async () => {
    const [rows, counts] = await Promise.all([
      CategoryModel.find({ archivedAt: null }).sort({ displayOrder: 1, name: 1 }).lean(),
      ProductModel.aggregate<{ _id: unknown; n: number }>([{ $match: { archivedAt: null } }, { $group: { _id: '$categoryId', n: { $sum: 1 } } }]),
    ]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return Promise.all(rows.map((c) => toCategoryDto(c, byId.get(String(c._id)) ?? 0)));
  })
  .route('post', '', { summary: 'Create a category', access: 'ADMIN', body: categoryBody, status: 201 }, async ({ user, body }) => {
    const upload = await requireUpload(body.imageKey, 'categories');
    const c = await CategoryModel.create({ ...body, _id: reservedId(upload), slug: await uniqueSlug(body.name, slugTaken) });
    await attach(body.imageKey);
    await audit(user.id, 'CREATE', 'category', c._id);
    return toCategoryDto(c.toObject(), 0);
  })
  .route('patch', '/:id', { summary: 'Edit a category', access: 'ADMIN', params: idParams, body: categoryPatch }, async ({ user, params, body }) => {
    if (body.imageKey) await requireUpload(body.imageKey, 'categories');
    const before = await CategoryModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, { $set: defined(body), ...('description' in body && !body.description && { $unset: { description: 1 } }) }).lean();
    if (!before) throw notFound('Category');
    if (body.imageKey && body.imageKey !== before.imageKey) { await attach(body.imageKey); await release(before.imageKey); }
    await audit(user.id, 'UPDATE', 'category', params.id, { fields: Object.keys(defined(body)) });
    return toCategoryDto((await CategoryModel.findById(params.id).lean())!);
  })
  .route('patch', '/:id/status', { summary: 'Activate or deactivate a category', access: 'ADMIN', params: idParams, body: statusBody }, async ({ user, params, body }) => {
    const c = await CategoryModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, body, { returnDocument: 'after' }).lean();
    if (!c) throw notFound('Category');
    await audit(user.id, body.isActive ? 'ACTIVATE' : 'DEACTIVATE', 'category', params.id);
    return toCategoryDto(c);
  })
  .route('delete', '/:id', { summary: 'Archive a category, optionally moving its products first', access: 'ADMIN', params: idParams, query: archiveCategoryQuery }, async ({ user, params, query }) => {
    await inTransaction(async (session) => {
      const category = await CategoryModel.findOne({ _id: params.id, archivedAt: null }).session(session);
      if (!category) throw notFound('Category');
      if (query.moveTo) {
        if (query.moveTo === params.id) throw badRequest('SAME_CATEGORY', 'Choose a different category to move products to');
        if (!(await CategoryModel.exists({ _id: query.moveTo, archivedAt: null }).session(session))) throw notFound('Destination category');
        await ProductModel.updateMany({ categoryId: params.id }, { categoryId: query.moveTo }, { session });
      }
      const left = await ProductModel.countDocuments({ categoryId: params.id, archivedAt: null }).session(session);
      if (left) throw conflict('CATEGORY_NOT_EMPTY', `Move or archive its ${left} product${left === 1 ? '' : 's'} first`, { products: left });
      category.set({ archivedAt: new Date(), isActive: false });
      await category.save({ session });
    });
    await audit(user.id, 'ARCHIVE', 'category', params.id, { movedTo: query.moveTo });
  });
