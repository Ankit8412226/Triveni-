import { settingsPatch } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { defined } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { attach, release, requireUpload } from '../uploads/upload.service';
import { StoreSettingsModel, getSettings, toPublicSettings, toSettingsDto } from './settings.model';

export const settingsModule = new ApiModule('', 'Settings')
  .route('get', '/settings/public', { summary: 'Store details for the apps', access: 'public' }, async () => toPublicSettings(await getSettings()))
  .route('get', '/admin/settings', { summary: 'Store settings', access: 'ADMIN' }, async () => toSettingsDto(await getSettings()))
  .route('patch', '/admin/settings', { summary: 'Change store settings', access: 'ADMIN', body: settingsPatch }, async ({ user, body: { logoKey, ...rest } }) => {
    if (logoKey) await requireUpload(logoKey, 'branding');
    const before = await getSettings();
    const after = await StoreSettingsModel.findByIdAndUpdate('store', { $set: { ...defined(rest), ...(logoKey && { logoKey }) }, ...(logoKey === null && { $unset: { logoKey: 1 } }) }, { returnDocument: 'after' }).lean();
    if (logoKey) await attach(logoKey);
    if (logoKey !== undefined && before.logoKey !== logoKey) await release(before.logoKey);
    await audit(user.id, 'UPDATE', 'settings', 'store', { fields: Object.keys(defined(rest)) });
    return toSettingsDto(after!);
  });
