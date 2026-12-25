'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { UserDto } from '@apna-mart/shared-types';
import { changePasswordBody } from '@apna-mart/validation';
import { z } from 'zod';
import { Button, Field, PasswordInput } from '@/components/ui/controls';
import { api, messageOf } from '@/lib/api';
import { useMe } from '@/lib/hooks';

const schema = changePasswordBody.extend({ confirm: z.string() }).refine((v) => v.confirm === v.newPassword, { path: ['confirm'], message: 'The two passwords do not match' });

export default function ChangePasswordPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setError('');
    try {
      const { user } = await api.post<{ user: UserDto }>('/auth/change-password', { currentPassword, newPassword });
      qc.setQueryData(['me'], user);
      toast.success('Password changed. Other devices were logged out.');
      router.replace('/');
    } catch (e) { setError(messageOf(e)); }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="text-center"><h1 className="text-xl font-semibold">Choose a new password</h1>{me.data?.mustChangePassword && <p className="mt-1 text-sm text-muted">The temporary password is only for getting started. Set your own to continue.</p>}</div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-danger">{error}</p>}
      <Field label="Current password" error={errors.currentPassword?.message}><PasswordInput autoComplete="current-password" {...register('currentPassword')} /></Field>
      <Field label="New password" error={errors.newPassword?.message} hint="At least 8 characters, with a letter and a number"><PasswordInput autoComplete="new-password" {...register('newPassword')} /></Field>
      <Field label="Repeat new password" error={errors.confirm?.message}><PasswordInput autoComplete="new-password" {...register('confirm')} /></Field>
      <Button type="submit" className="w-full" loading={isSubmitting}>Save password</Button>
      {me.data?.mustChangePassword ? null : <Button variant="ghost" className="w-full" asChild><Link href="/">Back</Link></Button>}
    </form>
  );
}
