import { addressBody, idParams } from '@apna-mart/validation';
import { inTransaction } from '../../config/db';
import { ApiModule } from '../../utils/api-module';
import { badRequest, notFound } from '../../utils/errors';
import { AddressModel, toAddressDto } from './address.model';

const MAX_ADDRESSES = 20;

/** Swaps the default in one transaction: the unique index allows only one at a time. */
const makeDefault = (userId: string, id: unknown) => inTransaction(async (session) => {
  await AddressModel.updateMany({ userId, isDefault: true, _id: { $ne: id } }, { isDefault: false }, { session });
  const a = await AddressModel.findOneAndUpdate({ _id: id, userId }, { isDefault: true }, { session, returnDocument: 'after' }).lean();
  if (!a) throw notFound('Address');
  return a;
});

export const addressModule = new ApiModule('/addresses', 'Addresses')
  .route('get', '', { summary: 'List my addresses', access: 'CUSTOMER' }, async ({ user }) =>
    (await AddressModel.find({ userId: user.id }).sort({ isDefault: -1, createdAt: -1 }).lean()).map(toAddressDto))
  .route('post', '', { summary: 'Add an address', access: 'CUSTOMER', body: addressBody, status: 201 }, async ({ user, body: { isDefault, ...fields } }) => {
    const count = await AddressModel.countDocuments({ userId: user.id });
    if (count >= MAX_ADDRESSES) throw badRequest('TOO_MANY_ADDRESSES', `You can save up to ${MAX_ADDRESSES} addresses`);
    const created = await AddressModel.create({ ...fields, userId: user.id });
    return toAddressDto(isDefault || count === 0 ? await makeDefault(user.id, created._id) : created.toObject());
  })
  .route('patch', '/:id', { summary: 'Edit an address', access: 'CUSTOMER', params: idParams, body: addressBody }, async ({ user, params, body: { isDefault, ...fields } }) => {
    // Optional fields left blank are cleared, so an old landmark can be removed.
    const blank = Object.fromEntries((['landmark', 'village', 'instructions'] as const).filter((k) => !fields[k]).map((k) => [k, 1 as const]));
    const a = await AddressModel.findOneAndUpdate({ _id: params.id, userId: user.id }, { $set: fields, ...(Object.keys(blank).length && { $unset: blank }) }, { returnDocument: 'after' }).lean();
    if (!a) throw notFound('Address');
    return toAddressDto(isDefault ? await makeDefault(user.id, a._id) : a);
  })
  .route('patch', '/:id/default', { summary: 'Make an address the default', access: 'CUSTOMER', params: idParams }, async ({ user, params }) => toAddressDto(await makeDefault(user.id, params.id)))
  .route('delete', '/:id', { summary: 'Delete an address', access: 'CUSTOMER', params: idParams }, async ({ user, params }) => {
    const gone = await AddressModel.findOneAndDelete({ _id: params.id, userId: user.id }).lean();
    if (!gone) throw notFound('Address');
    if (gone.isDefault) {
      const next = await AddressModel.findOne({ userId: user.id }).sort({ createdAt: -1 }).lean();
      if (next) await makeDefault(user.id, next._id);
    }
  });
