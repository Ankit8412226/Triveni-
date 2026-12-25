'use client';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button, Field, Textarea } from './controls';

export function Dialog({ open, onClose, title, description, children, wide }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-dark/40" />
        <D.Content {...(!description && { 'aria-describedby': undefined })} className={cn('fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] animate-rise overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-none sm:rounded-2xl sm:p-6', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <div><D.Title className="text-lg font-semibold">{title}</D.Title>{description && <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>}</div>
            <D.Close asChild><Button variant="ghost" size="icon" aria-label="Close" className="-mr-2 -mt-2"><X /></Button></D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

interface ConfirmProps { open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: string; action: string; loading?: boolean; danger?: boolean; children?: ReactNode }
export function Confirm({ open, onClose, onConfirm, title, description, action, loading, danger, children }: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {children}
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Go back</Button><Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{action}</Button></div>
    </Dialog>
  );
}

/** Asks for a reason, with one-tap common answers. Mount it only while open so it starts empty. */
export function ReasonDialog({ onClose, onSubmit, title, description, action, suggestions, loading }: { onClose: () => void; onSubmit: (reason: string) => void; title: string; description: string; action: string; suggestions: string[]; loading?: boolean }) {
  const [reason, setReason] = useState('');
  const ok = reason.trim().length >= 3;
  return (
    <Dialog open onClose={onClose} title={title} description={description}>
      <div className="mb-3 flex flex-wrap gap-2">{suggestions.map((s) => <button key={s} type="button" onClick={() => setReason(s)} className={cn('rounded-full border border-line px-3 py-1.5 text-sm hover:bg-slate-50', s === reason && 'border-primary bg-light')}>{s}</button>)}</div>
      <Field label="Reason (the customer will see this)"><Textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Go back</Button><Button variant="danger" disabled={!ok} loading={loading} onClick={() => onSubmit(reason.trim())}>{action}</Button></div>
    </Dialog>
  );
}
