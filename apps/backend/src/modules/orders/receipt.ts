import { createRequire } from 'node:module';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { OrderDto, PublicSettingsDto } from '@apna-mart/shared-types';
import { COLORS, ORDER_STATUS_LABELS, formatDateTime, formatPaise, formatUnit } from '@apna-mart/shared-utils';

const require = createRequire(import.meta.url);
// TrueType on purpose: PDFKit embeds WOFF2 fonts without usable outlines, which prints a blank page.
const fontDir = path.dirname(require.resolve('@expo-google-fonts/noto-sans-devanagari/package.json'));
const FONT = { 400: path.join(fontDir, '400Regular/NotoSansDevanagari_400Regular.ttf'), 700: path.join(fontDir, '700Bold/NotoSansDevanagari_700Bold.ttf') } as const;

/** Hindi and Latin parts are laid out separately, so Hindi letters join correctly in mixed addresses. */
const runs = (s: string) => (s.match(/[\u0900-\u097F\u200C\u200D]+(?:\s+[\u0900-\u097F\u200C\u200D]+)*|[^\u0900-\u097F]+/g) ?? ['']);
const money = (p: number) => formatPaise(p).replace('₹', 'Rs. ');

export function buildReceipt(o: OrderDto, s: PublicSettingsDto): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 32, info: { Title: `Receipt ${o.orderNumber}`, Author: s.storeName } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    doc.registerFont('400', FONT[400]).registerFont('700', FONT[700]);

    const left = 32, right = doc.page.width - 32;
    const write = (text: string, size = 9, bold = false, color: string = COLORS.text, x = left, width = right - left) => {
      doc.font(bold ? '700' : '400').fontSize(size).fillColor(color);
      const parts = runs(text);
      parts.forEach((part, i) => {
        const options = { width, continued: i < parts.length - 1 };
        if (i === 0) doc.text(part, x, doc.y, options); else doc.text(part, options);
      });
    };
    const row = (label: string, value: string, bold = false) => {
      const y = doc.y;
      write(label, bold ? 11 : 9, bold, COLORS.text, left, 250);
      const end = doc.y;
      doc.font(bold ? '700' : '400').fontSize(bold ? 11 : 9).text(value, right - 110, y, { width: 110, align: 'right' });
      doc.y = Math.max(end, doc.y) + 3;
    };
    const rule = () => { doc.moveDown(0.5).moveTo(left, doc.y).lineTo(right, doc.y).strokeColor(COLORS.border).stroke().moveDown(0.5); };

    write(s.storeName, 20, true, COLORS.primary);
    write(`By ${s.companyName}`, 9, false, COLORS.muted);
    if (s.storeAddress) write(s.storeAddress, 8, false, COLORS.muted);
    if (s.contactNumber) write(`Phone: ${s.contactNumber}`, 8, false, COLORS.muted);
    rule();
    write(`Order ${o.orderNumber}`, 12, true);
    write(`${formatDateTime(o.createdAt)}  |  ${ORDER_STATUS_LABELS[o.status]}`, 9, false, COLORS.muted);
    doc.moveDown(0.6);
    const a = o.deliveryAddress;
    write(`${a.fullName}, ${a.phone}`, 9, true);
    write([a.houseNumber, a.street, a.locality, a.landmark, a.village, a.city, `${a.state} - ${a.pincode}`].filter(Boolean).join(', '));
    rule();
    for (const i of o.items) row(`${i.productName} (${formatUnit(i.unitValue, i.unit)})  x ${i.quantity}`, money(i.totalPriceInPaise));
    rule();
    row('Subtotal', money(o.subtotalInPaise));
    row('Delivery', o.deliveryChargeInPaise ? money(o.deliveryChargeInPaise) : 'Free');
    if (o.discountInPaise) row(`Coupon ${o.couponCode ?? ''}`, `- ${money(o.discountInPaise)}`);
    row('Total', money(o.totalAmountInPaise), true);
    write(`Cash on Delivery: ${o.paymentStatus === 'COLLECTED' ? 'paid' : 'not yet paid'}`, 9, false, COLORS.muted);
    doc.end();
  });
}
