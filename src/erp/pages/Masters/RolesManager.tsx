import { useEffect, useState } from 'react';
import axios from 'axios';
import { api } from '@erp/lib/api';
import { useAuth } from '@erp/context/AuthContext';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';

interface RoleRecord {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
  permissions: number[];
}
interface PermissionRecord {
  id: number;
  name: string;
  app: string;
  model: string;
  code: string;
}

const roleCode = (name: string) => name.toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);

export function RolesManager() {
  const { user } = useAuth();
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeEdited, setCodeEdited] = useState(false);
  const [active, setActive] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const demo = !user || user.id.startsWith('demo-');

  const fail = (e: unknown) => setError(axios.isAxiosError(e)
    ? e.response?.status === 403 ? 'Sign in as a Django superuser to manage roles.'
      : e.response ? JSON.stringify(e.response.data) : 'Cannot reach the role service.'
    : 'Unable to save roles.');

  const load = async () => {
    const records: RoleRecord[] = [];
    for (let page = 1; ; page++) {
      const { data } = await api.get('/roles/', { params: { page } });
      records.push(...data.results);
      if (!data.next) break;
    }
    const { data } = await api.get<PermissionRecord[]>('/roles/available-permissions/');
    setRoles(records);
    setPermissions(data);
  };
  useEffect(() => {
    if (demo) return;
    setBusy(true);
    void load().catch(fail).finally(() => setBusy(false));
  }, [user?.id]);

  const reset = () => {
    setEditing(null); setName(''); setCode(''); setCodeEdited(false);
    setActive(true); setSelected([]); setSearch('');
  };
  const edit = (role: RoleRecord) => {
    setEditing(role.id); setName(role.name); setCode(role.code); setCodeEdited(true);
    setActive(role.is_active); setSelected(role.permissions); setSearch('');
    setError(''); setNotice('');
  };
  const save = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const fields = { name: name.trim(), code, is_active: active, permissions: selected };
      if (editing === null) await api.post('/roles/', fields);
      else await api.patch(`/roles/${editing}/`, fields);
      reset();
      setNotice('Role saved. It is available in Masters → Users when active.');
      await load();
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  };
  const matching = permissions.filter(p =>
    `${p.app} ${p.model} ${p.name} ${p.code}`.toLowerCase().includes(search.toLowerCase()));
  const groups = [...new Set(matching.map(p => `${p.app} / ${p.model}`))];
  return <section className="min-w-0 space-y-4">
    <h2 className="text-xl font-semibold">Roles</h2>
    <p className="text-sm text-gray-600">Create roles and choose their permissions. Active roles appear in the Users role dropdown.</p>
    {demo ? <p>Sign in with a real superuser account to manage roles.</p> : <>
      <form className="space-y-4 rounded border p-4" onSubmit={e => { e.preventDefault(); void save(); }}>
        <h3 className="font-semibold">{editing === null ? 'Create role' : 'Edit role'}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Role name<input required maxLength={100} disabled={busy} className={ENTRY_INPUT} value={name} onChange={e => {
            setName(e.target.value);
            if (!codeEdited) setCode(roleCode(e.target.value));
          }} /></label>
          <label>Role code<input required pattern="[a-z][a-z0-9_]{0,31}" maxLength={32} disabled={busy || editing !== null}
            className={ENTRY_INPUT} value={code} onChange={e => { setCodeEdited(true); setCode(e.target.value); }} /></label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={active} disabled={busy} onChange={e => setActive(e.target.checked)} /> Active</label>
        <details className="rounded border p-3">
          <summary className="cursor-pointer font-medium">Permissions ({selected.length} selected)</summary>
          <input className={ENTRY_INPUT} placeholder="Search permissions" aria-label="Search permissions" value={search} onChange={e => setSearch(e.target.value)} />
          <div className="max-h-72 overflow-y-auto">
            {groups.map(group => <fieldset key={group} className="my-3 border-t pt-2">
              <legend className="font-medium">{group}</legend>
              {matching.filter(p => `${p.app} / ${p.model}` === group).map(p =>
                <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy}
                  checked={selected.includes(p.id)} onChange={e => setSelected(current => e.target.checked
                    ? [...current, p.id] : current.filter(id => id !== p.id))} />{p.name} ({p.code})</label>)}
            </fieldset>)}
            {!matching.length && <p>No matching permissions.</p>}
          </div>
        </details>
        <div className="flex gap-2"><button disabled={busy} className="rounded border px-4 py-2">{editing === null ? 'Create role' : 'Save changes'}</button>
          {editing !== null && <button type="button" disabled={busy} className="rounded border px-4 py-2" onClick={reset}>Cancel</button>}</div>
      </form>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th className="p-2">Role</th><th className="p-2">Code</th><th className="p-2">Status</th><th className="p-2">Permissions</th><th /></tr></thead>
        <tbody>{roles.map(role => <tr key={role.id} className="border-t">
          <td className="p-2">{role.name}</td><td className="p-2">{role.code}</td>
          <td className="p-2">{role.is_active ? 'Active' : 'Inactive'}</td><td className="p-2">{role.permissions.length}</td>
          <td className="p-2"><button type="button" disabled={busy} className="rounded border px-3 py-1" onClick={() => edit(role)}>Edit</button></td>
        </tr>)}</tbody>
      </table></div>
    </>}
    {notice && <p role="status" className="text-green-800">{notice}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}
