'use client';
import { ImageUp, LoaderCircle } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { PresignDto, UploadKind, UploadResultDto } from '@apna-mart/shared-types';
import { api, messageOf } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Phone photos are often over the 5 MB limit, so big pictures are shrunk before they are sent. */
async function prepare(file: File): Promise<Blob> {
  if (file.size < 1_500_000 && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This file is not a picture we can read. Use JPG, PNG or WebP.'); });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.9));
  if (!blob) throw new Error('Could not prepare this picture. Try another one.');
  return blob;
}

interface Props { kind: UploadKind; entityId?: string; url?: string; onUploaded: (r: UploadResultDto) => void; error?: string; label: string; wide?: boolean; hint?: string }
export function ImageUpload({ kind, entityId, url, onUploaded, error, label, wide, hint }: Props) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  async function send(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    try {
      const blob = await prepare(file);
      const p = await api.post<PresignDto>('/admin/uploads/presigned-url', { kind, entityId, contentType: blob.type, sizeInBytes: blob.size });
      const res = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: blob }).catch(() => null);
      if (!res?.ok) throw new Error('The picture did not upload. Check your connection and try again.');
      onUploaded(await api.post<UploadResultDto>('/admin/uploads/confirm', { uploadId: p.uploadId }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium">{label}</span>
      <label htmlFor={id} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void send(e.dataTransfer.files[0]); }}
        className={cn('relative flex cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-slate-50 text-center text-sm text-muted focus-within:border-primary hover:border-primary', wide ? 'aspect-[2/1] w-full' : 'size-40', over && 'border-primary bg-light', error && 'border-danger')}>
        {url ? <img src={url} alt="Current picture" className="size-full object-cover" /> : <span className="p-3"><ImageUp className="mx-auto mb-1 size-6" />Choose or drop a picture</span>}
        {url && !busy && <span className="absolute inset-x-0 bottom-0 bg-dark/75 py-1.5 text-xs font-medium text-white">Replace picture</span>}
        {busy && <span className="absolute inset-0 flex items-center justify-center bg-white/80 text-primary"><LoaderCircle className="size-7 animate-spin" aria-label="Uploading" /></span>}
        <input ref={input} id={id} type="file" accept="image/*" className="sr-only" aria-label={label} disabled={busy} onChange={(e) => void send(e.target.files?.[0])} />
      </label>
      <p className={cn('text-xs', error ? 'text-danger' : 'text-muted')}>{error ?? hint ?? 'JPG, PNG or WebP'}</p>
    </div>
  );
}
