import { Schema, model, type InferSchemaType } from 'mongoose';
import { ADDRESS_LABELS, type AddressDto, type AddressFields } from '@apna-mart/shared-types';

export const addressFieldsDef = {
  fullName: { type: String, required: true }, phone: { type: String, required: true }, houseNumber: { type: String, required: true },
  street: { type: String, required: true }, locality: { type: String, required: true }, landmark: String, village: String,
  city: { type: String, required: true }, state: { type: String, required: true }, pincode: { type: String, required: true }, instructions: String,
} as const;
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  ...addressFieldsDef,
  label: { type: String, enum: ADDRESS_LABELS, default: 'HOME', required: true },
  isDefault: { type: Boolean, default: false, required: true },
}, { timestamps: true });
schema.index({ userId: 1, isDefault: 1 }, { unique: true, partialFilterExpression: { isDefault: true } });
export type Address = InferSchemaType<typeof schema>;
export const AddressModel = model('Address', schema);

type Fields = { [K in keyof AddressFields]: AddressFields[K] | null };
export const pickAddress = (a: Fields): AddressFields => ({
  fullName: a.fullName!, phone: a.phone!, houseNumber: a.houseNumber!, street: a.street!, locality: a.locality!, landmark: a.landmark ?? undefined,
  village: a.village ?? undefined, city: a.city!, state: a.state!, pincode: a.pincode!, instructions: a.instructions ?? undefined,
});
export const toAddressDto = (a: Address & { _id: unknown }): AddressDto => ({ id: String(a._id), ...pickAddress(a), label: a.label, isDefault: a.isDefault });
