import { useAuth } from '@erp/context/AuthContext';
import { PrintImageInputs, type PrintImages } from '@erp/components/PrintSignOff';
import { NumberInput } from '@erp/components/ui/NumberInput';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { DateInput } from '../../components/DateInput';
import { api } from '@erp/lib/api';
import { formatDisplayDate, formatDisplayDateTime } from '@erp/lib/formatDisplayDate';
import { inventoryError } from '@erp/lib/rawInventoryApi';
import type { InventoryMachine } from '@erp/lib/machinesApi';

type Item = { kind: 'Spare' | 'Consumable'; id: string; code: string; name: string; unit: string };
type CatalogueItem = Item & {
  description: string; category: string; subcategory: string; supplier: string; department: string;
  storage_location: string; expense_classification: string; machine: string; minimum_stock: string;
  current_stock: string | null; reorder_quantity: string | null; unit_cost?: string | null;
};
type Material = Item & { planned: string; actual?: string; movement?: string };
type Entry = Item & { quantity: string };
type Task = { work: string; done?: boolean; remarks?: string };
type Job = {
  id: number; machine: number; machine_snapshot: Pick<InventoryMachine, 'name' | 'department' | 'type'>;
  issued_at: string; issued_on: string; issued_by: string; assigned_to: string; work_type: string;
  completed_at: string | null; completed_by: string; signed_by: string; service_date: string;
  tasks: Task[]; materials: Material[];
};
type Register = {
  today: string; machines: InventoryMachine[]; jobs: Job[]; materials: CatalogueItem[];
  canIssue: boolean; canComplete: boolean;
};
const endpoint = '/machine-preventives/';
const reference = (id: number) => 'MP-' + String(id).padStart(6, '0');
const itemKey = (item: Item) => item.kind + item.id;
const field = 'rounded-lg border border-slate-300 bg-white p-2 text-sm';
const panel = 'space-y-4 rounded-xl border bg-white p-5';
const button = 'rounded-lg border px-3 py-2 text-sm disabled:opacity-50';
const primary = 'rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50';

const defaults = ['Check oil levels and lubrication points', 'Grease bearings and moving parts',
  'Inspect wear and tear and record parts replaced', 'Test operation after servicing'].join('\n');

function MaterialEditor({ items, rows, change, planned }: {
  items: CatalogueItem[]; rows: Entry[]; change: (rows: Entry[]) => void; planned?: Material[];
}) {
  const available = items.filter(item => !rows.some(row => itemKey(row) === itemKey(item)));
  return <section className="space-y-2"><h3 className="font-semibold">{planned ? 'Actual materials used' : 'Planned materials'}</h3>
    {rows.map((row, index) => {
      const plan = planned?.find(item => itemKey(row) === itemKey(item));
      const item = items.find(candidate => itemKey(candidate) === itemKey(row));
      const details = item ? [
        ['On hand', item.current_stock == null ? 'Opening stock unavailable' : `${item.current_stock} ${item.unit}`],
        ['Description', item.description], ['Category', item.category], ['Subcategory', item.subcategory],
        ['Department', item.department], ['Machine', item.machine], ['Storage location', item.storage_location],
        ['Supplier', item.supplier], ['Expense classification', item.expense_classification],
        ['Minimum stock', item.minimum_stock], ['Reorder quantity', item.reorder_quantity], ['Unit cost', item.unit_cost],
      ] : [];
      return <div key={itemKey(row)} className="space-y-2 border-b pb-3"><div className="flex flex-wrap items-center gap-3">
        <span className="min-w-48 flex-1">{row.code} · {row.name}<small className="block text-slate-600">{row.kind}{plan && ' · Planned ' + Number(plan.planned) + ' ' + row.unit}</small></span>
        <label>{planned ? 'Used' : 'Quantity'} <NumberInput required aria-label={'Quantity for ' + row.name} className={field + ' w-24'}
          min={planned ? 0 : 0.000001} step="0.000001" value={row.quantity}
          onChange={e => change(rows.map((r, i) => i === index ? { ...r, quantity: e.target.value } : r))} /> {row.unit}</label>
        {!plan && <button type="button" className={button} onClick={() => change(rows.filter((_, i) => i !== index))}>Remove</button>}
      </div>
        {!!details.length && <dl className="grid gap-2 text-sm sm:grid-cols-3">
          {details.filter(([, value]) => value != null && value !== '').map(([label, value]) =>
            <div key={label}><dt className="text-slate-600">{label}</dt><dd>{value}</dd></div>)}
        </dl>}
      </div>;
    })}
    <div className="grid gap-3 sm:grid-cols-2">
      {(['Spare', 'Consumable'] as const).map(kind => {
        const options = available.filter(item => item.kind === kind);
        const label = kind === 'Spare' ? 'Spare part' : 'Consumable';
        return <label key={kind} className="grid gap-1">{label}
          <select className={field} value="" disabled={!options.length} onChange={event => {
            const item = options.find(option => itemKey(option) === event.target.value);
            if (item) change([...rows, { ...item, quantity: '' }]);
          }}>
            <option value="">{options.length ? 'Select ' + label.toLowerCase() : items.some(item => item.kind === kind) ? 'All items added' : 'No active items in inventory'}</option>
            {options.map(item => <option key={itemKey(item)} value={itemKey(item)}>
              {item.code} · {item.name} ({item.unit}){item.current_stock != null && ` · ${item.current_stock} on hand`}
            </option>)}
          </select>
        </label>;
      })}
    </div>
  </section>;
}

function SheetForm({ register, machine, job, saved }: {
  register: Register; machine: InventoryMachine; job?: Job; saved: (job: Job) => void;
}) {
  const [person, setPerson] = useState('');
  const [workType, setWorkType] = useState('Preventive service');
  const [work, setWork] = useState(defaults);
  const [date, setDate] = useState(register.today);
  const [tasks, setTasks] = useState(job?.tasks.map(task => ({ ...task, remarks: '', done: false })) ?? []);
  const [materials, setMaterials] = useState<Entry[]>((job?.materials ?? []).map(item => ({ ...item, quantity: '' })));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    const lines = materials.map(({ id, kind, quantity }) => ({ id, kind, quantity }));
    try {
      const response = job
        ? await api.post<Job>(endpoint + job.id + '/complete/', { tasks, materials: lines, signed_by: person, service_date: date })
        : await api.post<Job>(endpoint, { machine: machine.id, assigned_to: person, work_type: workType,
          tasks: work.split('\n').map(t => t.trim()).filter(Boolean), materials: lines });
      saved(response.data);
    } catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }
  return <form className={panel} onSubmit={submit}><fieldset disabled={busy} className="space-y-4">
    <legend className="mb-3 text-lg font-semibold">{job ? 'Record signed return' : 'Issue a job sheet'}</legend>
    <div className="flex flex-wrap gap-4"><label className="grid gap-1">{job ? 'Technician who signed' : 'Assigned technician'}
      <input className={field} required maxLength={150} value={person} onChange={e => setPerson(e.target.value)} /></label>
      {job ? <label className="grid gap-1">Service date<DateInput required min={job.issued_on} className={field} value={date} onValueChange={setDate} /></label>
        : <label className="grid gap-1">Work type<select className={field} value={workType} onChange={e => setWorkType(e.target.value)}>
          <option>Preventive service</option><option>Repair</option></select></label>}</div>
    {job ? tasks.map((task, index) => <div className="grid gap-2 border-t pt-3" key={index}>
      <label><input type="checkbox" required checked={task.done} onChange={e =>
        setTasks(tasks.map((t, i) => i === index ? { ...t, done: e.target.checked } : t))} /> {task.work} — done</label>
      <label className="grid gap-1">Technician remarks<input className={field} required maxLength={1000} value={task.remarks}
        onChange={e => setTasks(tasks.map((t, i) => i === index ? { ...t, remarks: e.target.value } : t))} /></label>
    </div>) : <label className="grid gap-1">Work checklist (one task per line)<textarea className={field} rows={5} required value={work} onChange={e => setWork(e.target.value)} /></label>}
    <MaterialEditor items={register.materials} rows={materials} change={setMaterials} planned={job?.materials} />
    <p className="text-sm text-slate-600">{job ? 'Enter zero for unused items. Completion posts the actual quantities to stock and activates the machine.'
      : 'Issuing this sheet takes the machine out of service until the signed work is completed.'}</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className={primary}>{busy ? 'Saving…' : job ? 'Complete and activate machine' : 'Issue job sheet'}</button>
  </fieldset></form>;
}

function SheetDetail({ job }: { job: Job }) {
  const { user } = useAuth();
  const [printImages, setPrintImages] = useState<PrintImages>({});
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  async function showPdf() {
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setError('Allow pop-ups for this site to open the printable job sheet.');
      return;
    }
    tab.opener = null;
    setOpening(true);
    setError('');
    try {
      const pdfUrl = endpoint + job.id + '/pdf/';
      const options = { responseType: 'blob' as const };
      const attachments = new FormData();
      if (printImages.signature) attachments.append('signature', printImages.signature);
      if (printImages.seal) attachments.append('seal', printImages.seal);
      const { data } = printImages.signature || printImages.seal
        ? await api.post<Blob>(pdfUrl, attachments, options)
        : await api.get<Blob>(pdfUrl, options);
      if (tab.closed) return;
      const url = URL.createObjectURL(data);
      tab.location.replace(url);
      const cleanup = window.setInterval(() => {
        if (!tab.closed) return;
        URL.revokeObjectURL(url);
        window.clearInterval(cleanup);
      }, 1000);
    } catch (cause) {
      tab.close();
      setError(inventoryError(cause));
    } finally {
      setOpening(false);
    }
  }
  const info = job.machine_snapshot;
  return <section className={panel}><h2 className="text-lg font-semibold">{reference(job.id)} · {job.work_type}</h2>
    <p>{info.name} · {info.type || 'Unclassified'} · {info.department || 'Unassigned department'}</p>
    <p className="text-sm">Issued {formatDisplayDate(job.issued_on)} by {job.issued_by} · Assigned to {job.assigned_to}</p>
    <ol className="list-inside list-decimal">{job.tasks.map((t, i) => <li key={i}>{t.work}{t.done && ' — Done. ' + t.remarks}</li>)}</ol>
    {!!job.materials.length && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>
      {['Material', 'Unit', 'Planned', 'Used', 'Stock issue'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{job.materials.map(m => <tr key={itemKey(m)} className="border-t"><td>{m.code} · {m.name}</td><td>{m.unit}</td>
        <td>{Number(m.planned)}</td><td>{m.actual === undefined ? '—' : Number(m.actual)}</td><td>{m.movement || '—'}</td></tr>)}</tbody></table></div>}
    {job.completed_at && <p>Signed by {job.signed_by} on {formatDisplayDate(job.service_date)}. Recorded by {job.completed_by} on {formatDisplayDateTime(job.completed_at)}.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {['admin', 'receptionist'].includes(user?.role ?? '') && <PrintImageInputs onChange={setPrintImages} />}
    <button type="button" className={button} disabled={opening} onClick={showPdf}>
      {opening ? 'Opening job sheet…' : 'Print'}
    </button>
  </section>;
}

function JobSheetDialog({ job, register, machine, saved, close }: {
  job: Job; register: Register; machine?: InventoryMachine; saved: (job: Job) => void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [recordingReturn, setRecordingReturn] = useState(false);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return <dialog ref={dialog} onClose={close} aria-labelledby="job-sheet-dialog-title"
    className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-xl border bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/50">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white px-5 py-3">
      <h2 id="job-sheet-dialog-title" className="font-semibold">Job sheet {reference(job.id)}</h2>
      <button type="button" className={button} autoFocus onClick={() => dialog.current?.close()}>Close</button>
    </header>
    <div className="space-y-4 p-5">
      <SheetDetail job={job} />
      {!job.completed_at && machine && register.canComplete && (recordingReturn
        ? <SheetForm register={register} machine={machine} job={job} saved={saved} />
        : <button type="button" className={primary} onClick={() => setRecordingReturn(true)}>Record signed return</button>)}
    </div>
  </dialog>;
}

function JobList({ jobs, completed, onSelect }: {
  jobs: Job[]; completed: boolean; onSelect: (job: Job) => void;
}) {
  return <section className={panel}>
    <h2 className="text-lg font-semibold">{completed ? 'Machine preventive log' : 'Open job sheets'}</h2>
    {!jobs.length ? <p>{completed ? 'No completed job sheets.' : 'No open job sheets.'}</p> :
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{['Job sheet', 'Machine', 'Type', 'Department', 'Condition', 'Maintenance', ''].map(label =>
          <th className="p-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{jobs.map(job => <tr key={job.id} className="border-t">
          <td className="p-2">{reference(job.id)}</td>
          <td className="p-2">{job.machine_snapshot.name}</td>
          <td className="p-2">{job.machine_snapshot.type || 'Unclassified'}</td>
          <td className="p-2">{job.machine_snapshot.department || 'Unassigned'}</td>
          <td className="p-2">{completed ? 'Active / Working (serviced)' : 'Under maintenance'}</td>
          <td className="p-2">{completed ? 'Done / ' + formatDisplayDate(job.service_date) : 'Awaiting signed return'}</td>
          <td className="p-2"><button type="button" className={button} aria-haspopup="dialog"
            onClick={() => onSelect(job)}>View sheet</button></td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}

export function MachinePreventives() {
  const [data, setData] = useState<Register>();
  const [machineId, setMachineId] = useState('');
  const [jobId, setJobId] = useState<number>();
  const [creating, setCreating] = useState(false);
  const sheetSection = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setData((await api.get<Register>(endpoint, { timeout: 15000 })).data);
    } catch (cause) {
      setError(inventoryError(cause));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (creating) sheetSection.current?.scrollIntoView({ block: 'start' });
  }, [creating]);

  function startSheet() {
    setCreating(true);
    setMachineId('');
    setJobId(undefined);
    setNotice('');
    void load();
  }

  function openSheet(job: Job) {
    setCreating(false);
    setJobId(job.id);
  }

  const openJobs = data?.jobs.filter(job => !job.completed_at) ?? [];
  const completedJobs = data?.jobs.filter(job => job.completed_at)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')) ?? [];
  const openMachines = new Set(openJobs.map(job => String(job.machine)));
  const machine = data?.machines.find(row => row.id === machineId);
  const selectedJob = data?.jobs.find(job => job.id === jobId);
  const selectedMachine = data?.machines.find(row => row.id === String(selectedJob?.machine));

  function saved(result: Job) {
    setData(current => current && ({ ...current, jobs: [result, ...current.jobs.filter(job => job.id !== result.id)] }));
    setCreating(false);
    setJobId(result.completed_at ? undefined : result.id);
    setNotice(result.completed_at ? 'Machine activated. The completed sheet is in the preventive log.' : 'Sheet issued. Print it for the technician.');
  }

  return <div className="space-y-5 p-4 md:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">Machine Preventives</h1>
      {data?.canIssue && <button type="button" className={primary} disabled={creating || loading}
        onClick={startSheet}>Create job sheet</button>}
    </header>
    {error && <p role="alert" className="text-red-700">{error} <button type="button" className={button} onClick={load}>Retry</button></p>}
    {loading && <p role="status">Loading job sheets and inventory...</p>}
    {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">{notice}</p>}
    {data && <>
      {creating && <div ref={sheetSection} className="space-y-4">
        <section className={panel}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">New job sheet</h2>
            <button type="button" className={button} onClick={() => setCreating(false)}>Cancel</button>
          </div>
          <label className="grid gap-1 sm:max-w-md">Machine
            <select className={field} disabled={loading} value={machineId} onChange={event => setMachineId(event.target.value)}>
              <option value="">Select an inventory machine</option>
              {data.machines.map(row => <option key={row.id} value={row.id} disabled={openMachines.has(row.id)}>
                {row.name}{openMachines.has(row.id) ? ' (open job sheet)' : ''}
              </option>)}
            </select>
          </label>
          {!data.machines.length && !loading && <p>No machines are registered. <Link className="underline" to="/machines">Go to Machines</Link>.</p>}
          {machine && <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-600">Type</dt><dd>{machine.type || 'Unclassified'}</dd></div>
            <div><dt className="text-sm text-slate-600">Department</dt><dd>{machine.department || 'Unassigned'}</dd></div>
          </dl>}
        </section>
        {machine && !openMachines.has(machine.id) && <SheetForm key={machine.id}
          register={data} machine={machine} saved={saved} />}
      </div>}
      <JobList jobs={openJobs} completed={false} onSelect={openSheet} />
      <JobList jobs={completedJobs} completed onSelect={openSheet} />
      {selectedJob && <JobSheetDialog key={selectedJob.id} job={selectedJob} machine={selectedMachine}
        register={data} saved={saved} close={() => setJobId(undefined)} />}
    </>}
  </div>;
}
