'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { UserDto } from '@apna-mart/shared-types';
import { adminLoginBody } from '@apna-mart/validation';
import { Button, Field, Input, PasswordInput } from '@/components/ui/controls';
import { api, messageOf } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(adminLoginBody), defaultValues: { email: '', password: '' } });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      const { user } = await api.login<{ user: UserDto }>('/auth/admin/login', values);
      qc.clear();
      qc.setQueryData(['me'], user);
      router.replace(user.mustChangePassword ? '/change-password' : '/');
    } catch (e) { setError(messageOf(e)); }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h1 className="text-center text-xl font-semibold">Store admin login</h1>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-danger">{error}</p>}
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="username" autoFocus {...register('email')} /></Field>
      <Field label="Password" error={errors.password?.message}><PasswordInput autoComplete="current-password" {...register('password')} /></Field>
      <Button type="submit" className="w-full" loading={isSubmitting}>Log in</Button>
    </form>
  );
}
