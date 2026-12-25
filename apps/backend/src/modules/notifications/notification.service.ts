import type { ClientSession } from 'mongoose';
import type { NotificationDto } from '@apna-mart/shared-types';
import { mediaUrl } from '../../services/storage';
import { iso } from '../../utils/helpers';
import { NotificationJobModel, NotificationModel, type Notification } from './notification.model';

export interface Message { eventId: string; userId: unknown; type: string; title: string; body: string; data?: Record<string, string>; push: boolean }

/**
 * Writes inbox entries and push jobs inside the caller's transaction. Nothing is sent here:
 * the worker does that later, so a push outage can never fail or slow down an order.
 * Bodies appear on lock screens: no names, addresses, phone numbers or amounts.
 */
export async function queueNotifications(messages: Message[], session: ClientSession): Promise<void> {
  if (!messages.length) return;
  const rows = messages.map(({ push: _push, data = {}, ...m }) => ({ ...m, data, eventId: `${m.eventId}:${String(m.userId)}` }));
  await NotificationModel.insertMany(rows, { session });
  const jobs = rows.filter((_, i) => messages[i]!.push).map(({ type, ...r }) => ({ ...r, kind: 'PUSH' as const, data: { ...r.data, type } }));
  if (jobs.length) await NotificationJobModel.insertMany(jobs, { session });
}

export const toNotificationDto = async (n: Notification & { _id: unknown }): Promise<NotificationDto> => ({
  id: String(n._id), type: n.type, title: n.title, body: n.body, imageUrl: n.imageKey ? await mediaUrl(n.imageKey) : undefined, data: n.data as Record<string, string>, readAt: iso(n.readAt), createdAt: iso(n.createdAt)!,
});
