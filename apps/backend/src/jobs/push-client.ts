import { Expo, type ExpoPushMessage } from 'expo-server-sdk';
import { env } from '../config/env';

export interface PushResult { token: string; ticketId?: string; error?: string }
export interface ReceiptResult { ok: boolean; error?: string }
/** The one seam between our queue and Expo, so queue behaviour can be tested without the network. */
export interface PushClient {
  send(messages: (ExpoPushMessage & { to: string })[]): Promise<PushResult[]>;
  receipts(ids: string[]): Promise<Record<string, ReceiptResult>>;
}

export function expoPushClient(): PushClient {
  const expo = new Expo({ accessToken: env.EXPO_ACCESS_TOKEN });
  return {
    async send(messages) {
      const out: PushResult[] = [];
      for (const chunk of expo.chunkPushNotifications(messages)) {
        const sent = chunk as typeof messages;
        try {
          const tickets = await expo.sendPushNotificationsAsync(chunk);
          tickets.forEach((t, i) => out.push(t.status === 'ok' ? { token: sent[i]!.to, ticketId: t.id } : { token: sent[i]!.to, error: t.details?.error ?? t.message }));
        } catch (e) {
          // Earlier chunks may have gone out; report per device so only the failed ones are retried.
          sent.forEach((m) => out.push({ token: m.to, error: `REQUEST_FAILED: ${(e as Error).message}` }));
        }
      }
      return out;
    },
    async receipts(ids) {
      const out: Record<string, ReceiptResult> = {};
      for (const chunk of expo.chunkPushNotificationReceiptIds(ids)) {
        for (const [id, r] of Object.entries(await expo.getPushNotificationReceiptsAsync(chunk))) out[id] = r.status === 'ok' ? { ok: true } : { ok: false, error: r.details?.error ?? r.message };
      }
      return out;
    },
  };
}
