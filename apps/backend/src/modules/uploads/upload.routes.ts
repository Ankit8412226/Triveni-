import { confirmUploadBody, idParams, presignBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import * as uploads from './upload.service';

export const uploadModule = new ApiModule('/admin/uploads', 'Uploads')
  .route('post', '/presigned-url', { summary: 'Get a short-lived link to upload an image', access: 'ADMIN', body: presignBody, status: 201 }, ({ user, body }) => uploads.presign(user.id, body))
  .route('post', '/confirm', { summary: 'Validate, optimise and store an uploaded image', access: 'ADMIN', body: confirmUploadBody }, ({ body }) => uploads.confirm(body.uploadId))
  .route('delete', '/:id', { summary: 'Discard an unused upload', access: 'ADMIN', params: idParams }, ({ params }) => uploads.discard(params.id));
