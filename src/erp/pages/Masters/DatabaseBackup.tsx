import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@erp/lib/api';
import { useAuth } from '@erp/context/AuthContext';

const endpoint = '/management/database-backup/';

export function DatabaseBackup() {
  const { user } = useAuth();
  const [available, setAvailable] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user?.role !== 'admin') return;
    const controller = new AbortController();
    api.get<{ available: boolean }>(endpoint, { signal: controller.signal })
      .then(({ data }) => setAvailable(data.available))
      .catch(() => setAvailable(false));
    return () => controller.abort();
  }, [user?.id, user?.role]);

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { data } = await api.post<Blob>(endpoint, { password }, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'navapack-backup-' + new Date().toISOString().slice(0, 10) + '.json.gz';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMessage('Backup downloaded.');
    } catch (error) {
      const response = (error as { response?: { data?: unknown } }).response;
      let detail = 'Download failed. Please try again.';
      if (response?.data instanceof Blob) {
        const data = await response.data.text();
        try {
          const body = JSON.parse(data);
          if (typeof body.detail === 'string') detail = body.detail;
        } catch {
          // A proxy can return an HTML error page.
        }
      }
      setMessage(detail);
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  if (!available || user?.role !== 'admin') return null;
  return (
    <details className="mt-4 rounded-xl border p-4">
      <summary className="cursor-pointer font-semibold">Database backup</summary>
      <form className="mt-3 space-y-3" onSubmit={download}>
        <p className="text-sm">Download a compressed data backup. It contains sensitive company and account data.</p>
        <label className="block text-sm">
          Confirm your password
          <input className="ml-2 rounded border p-2" type="password" autoComplete="current-password"
            required maxLength={1024} value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <button className="rounded border px-4 py-2 disabled:opacity-50" disabled={busy} type="submit">
          {busy ? 'Preparing backup…' : 'Download backup'}
        </button>
        {message && <p role="status" className="text-sm">{message}</p>}
      </form>
    </details>
  );
}
