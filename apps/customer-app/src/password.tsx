import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { SessionDto } from '@apna-mart/shared-types';
import { changePasswordBody } from '@apna-mart/validation';
import { api } from './api';
import { useSession } from './session';
import { Button, Input, Problem } from './ui';

export function ChangePassword({ temporary, onDone }: { temporary?: boolean; onDone: () => void }) {
  const { start } = useSession(), [currentPassword, setCurrent] = useState(''), [newPassword, setNew] = useState(''), [bad, setBad] = useState<string>();
  const save = useMutation({ mutationFn: async () => start(await api.post<SessionDto>('/auth/change-password', { currentPassword, newPassword })), onSuccess: onDone });
  const submit = () => { const r = changePasswordBody.safeParse({ currentPassword, newPassword }); setBad(r.success ? undefined : r.error.issues[0]?.message); if (r.success) save.mutate(); };
  return <><Input label={temporary ? 'Temporary password' : 'Current password'} password value={currentPassword} onChangeText={setCurrent} /><Input label="New password" password autoComplete="new-password" value={newPassword} onChangeText={setNew} error={bad} hint="At least 8 characters, with a letter and a number." /><Problem error={save.error} /><Button title="Save new password" loading={save.isPending} disabled={!currentPassword || !newPassword} onPress={submit} /></>;
}
