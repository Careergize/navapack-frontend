import { useState } from 'react';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { useAuth } from '@erp/context/AuthContext';
import { useJobCards } from '@erp/context/JobCardsContext';
import type { JobCard, JobProductionStage } from '@erp/types';
import { JOB_BUTTON, jobDate } from './JobCardUI';

const fields = [
  ['handledBy', 'Job handled by'],
  ['notes', 'Additional notes'],
  ['qualityResult', 'Quality check result'],
  ['inspectionResult', 'Inspection result'],
] as const;

export function StepRecordForm({ card, parent, stage }: {
  card: JobCard; parent: JobCard; stage: JobProductionStage;
}) {
  const { user } = useAuth();
  const { saveStepRecord } = useJobCards();
  const record = card.stepRecords?.[stage.id];
  const manager = user?.role === 'admin' || user?.role === 'production_manager';
  const canWrite = manager || user?.role === 'receptionist' ||
    (user?.role === 'production_operator' && !!stage.assignedOperatorId && stage.assignedOperatorId === user.id);
  const [values, setValues] = useState(() => ({ handledBy: record?.handledBy ?? '', notes: record?.notes ?? '',
    qualityResult: record?.qualityResult ?? '', inspectionResult: record?.inspectionResult ?? '' }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const send = async (command: 'save' | 'check' | 'approve') => {
    setBusy(true); setError(''); setNotice('');
    try {
      await saveStepRecord(card.id, {
        stageId: stage.id, command,
        ...(command === 'save' ? { record: values } : {}),
      });
      setNotice('Department record saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the department record.');
    } finally { setBusy(false); }
  };
  if (!parent.workflowKey || !stage.required || stage.kind !== 'production') return null;
  return <section className="space-y-3 rounded-card border p-4">
    <h3 className="font-semibold text-navy">Department job sheet record</h3>
    <div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, label]) => <label key={key} className="text-sm">{label}
      <textarea rows={2} maxLength={2000} className={ENTRY_INPUT} value={values[key]}
        readOnly={!canWrite || !!record?.approved} onChange={event => setValues({ ...values, [key]: event.target.value })} />
    </label>)}</div>
    {(['saved', 'checked', 'approved'] as const).map(key => record?.[key] &&
      <p key={key} className="text-sm capitalize">{key} by {record[key].by} ? {jobDate(record[key].at)}</p>)}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {canWrite && !record?.approved && <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} className={JOB_BUTTON} onClick={() => void send('save')}>Save department record</button>
      {manager && stage.status === 'Completed' && record?.saved && <>
        <button type="button" disabled={busy} className={JOB_BUTTON} onClick={() => void send('check')}>Mark checked</button>
        <button type="button" disabled={busy || !record.checked} className={JOB_BUTTON} onClick={() => void send('approve')}>Approve department record</button>
      </>}
    </div>}
  </section>;
}
