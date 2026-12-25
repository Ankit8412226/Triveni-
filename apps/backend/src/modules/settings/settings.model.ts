import { Schema, model, type InferSchemaType } from 'mongoose';
import type { PublicSettingsDto, SettingsDto } from '@apna-mart/shared-types';
import { isWithinHours, istTimeOfDay } from '@apna-mart/shared-utils';
import { mediaUrl } from '../../services/storage';

const str = (d: string) => ({ type: String, default: d });
const num = (d: number) => ({ type: Number, default: d, required: true });
const bool = (d: boolean) => ({ type: Boolean, default: d, required: true });
const schema = new Schema({
  _id: { type: String, default: 'store' },
  storeName: str('Apna Mart'), companyName: str('Triveni Enterprises'), logoKey: String, storeAddress: str(''), contactNumber: str(''),
  whatsappNumber: str(''), supportEmail: str(''), openingTime: str('08:00'), closingTime: str('21:00'), enforceStoreHours: bool(false),
  acceptingOrders: bool(true), minimumOrderInPaise: num(0), deliveryChargeInPaise: num(0), freeDeliveryThresholdInPaise: num(0),
  estimatedDeliveryMinutes: num(60), cancellationPolicy: str(''), privacyPolicy: str(''), termsAndConditions: str(''),
}, { timestamps: true });
export const StoreSettingsModel = model('StoreSettings', schema);
export type StoreSettings = InferSchemaType<typeof schema>;

export const getSettings = async (): Promise<StoreSettings> =>
  (await StoreSettingsModel.findOneAndUpdate({ _id: 'store' }, {}, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean())!;

/** Why the store is not taking orders now, or null when it is. */
export function closedReason(s: StoreSettings, now = new Date()): string | null {
  if (!s.acceptingOrders) return 'The store is not accepting orders right now';
  if (s.enforceStoreHours && !isWithinHours(istTimeOfDay(now), s.openingTime!, s.closingTime!)) return `The store takes orders between ${s.openingTime} and ${s.closingTime}`;
  return null;
}

export async function toPublicSettings(s: StoreSettings): Promise<PublicSettingsDto> {
  return {
    storeName: s.storeName!, companyName: s.companyName!, logoUrl: s.logoKey ? await mediaUrl(s.logoKey) : undefined, storeAddress: s.storeAddress!,
    contactNumber: s.contactNumber!, whatsappNumber: s.whatsappNumber!, supportEmail: s.supportEmail!, openingTime: s.openingTime!, closingTime: s.closingTime!,
    enforceStoreHours: s.enforceStoreHours, acceptingOrders: s.acceptingOrders, minimumOrderInPaise: s.minimumOrderInPaise, deliveryChargeInPaise: s.deliveryChargeInPaise,
    freeDeliveryThresholdInPaise: s.freeDeliveryThresholdInPaise, estimatedDeliveryMinutes: s.estimatedDeliveryMinutes, currency: 'INR',
    cancellationPolicy: s.cancellationPolicy!, privacyPolicy: s.privacyPolicy!, termsAndConditions: s.termsAndConditions!,
  };
}
export const toSettingsDto = async (s: StoreSettings): Promise<SettingsDto> => ({ ...(await toPublicSettings(s)), logoKey: s.logoKey ?? undefined });
