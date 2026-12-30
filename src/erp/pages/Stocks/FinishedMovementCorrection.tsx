import { NumberInput } from '@erp/components/ui/NumberInput';
import { DateInput } from '../../../components/DateInput';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ENTRY_INPUT } from '@erp/components/ui/SearchSelect';
import { api } from '@erp/lib/api';
import { type FinishedGoodsMovement } from '@erp/lib/finishedGoodsData';
import { formatDisplayDate } from '@erp/lib/formatDisplayDate';
import { inventoryError } from '@erp/lib/rawInventoryApi';

function source(movement: FinishedGoodsMovement) {
  if (movement.goodsReceivedNoteId) return { label: 'Goods Received Note', path: `/goods-received-notes/${movement.goodsReceivedNoteId}` };
  if (movement.purchaseOrderId) return { label: 'Purchase Order', path: `/purchase-orders/${movement.purchaseOrderId}` };
  if (movement.salesOrderId) return { label: 'Sales Order', path: `/sales-orders/${movement.salesOrderId}` };
  if (movement.jobCardId) return { label: 'Job Card', path: `/job-cards/${movement.jobCardId}` };
}

export function FinishedMovementCorrection({ productId, label, movements, onClose, onSaved }: {
  productId: string;
  label: string;
  movements: FinishedGoodsMovement[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const command = useRef<{ payload: string; id: string }>(null);
  const [movementId, setMovement] = useState('');
  const [date, setDate] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [statusError, setStatusError] = useState('');
  const movement = movements.find(row => row.id === movementId);
  const recordSource = movement && source(movement);
  const posting = statuses[movementId];
  const protectedPosting = posting === 'Posted' || posting === 'Cancelled';
  const linked = movement && (recordSource || movement.dispatchId || movement.salesOrderItemId ||
    movement.manufacturingItemId || movement.qualityReleaseId || movement.stockApprovalId || movement.reversalOf ||
    movement.sale || movement.movementPurpose === 'sale' || movements.some(row => row.reversalOf === movement.id));

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<{ statuses: Record<string, string> }>('/finished-stock/corrections/', {
      params: { productId }, signal: controller.signal,
    }).then(({ data }) => setStatuses(data.statuses)).catch(cause => {
      if (!controller.signal.aborted) setStatusError(inventoryError(cause));
    });
    return () => controller.abort();
  }, [productId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!movement || linked || protectedPosting || saving) return;
    const payload = { productId, movementId, expectedQuantity: String(movement.quantity),
      expectedCorrectionId: movement.lastCorrection?.id ?? null, expectedDate: movement.date, date, quantity, reason: reason.trim() };
    if (!payload.reason || (date === movement.date && Number(quantity) === movement.quantity)) {
      setError('Change the date or quantity and enter a correction reason.');
      return;
    }
    const serialized = JSON.stringify(payload);
    if (command.current?.payload !== serialized) command.current = { payload: serialized, id: crypto.randomUUID() };
    setSaving(true);
    setError('');
    try {
      await api.post('/finished-stock/corrections/', { ...payload, commandId: command.current.id });
      onSaved();
    } catch (cause) {
      setError(inventoryError(cause));
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby={title} onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}
    className="m-auto max-h-[90vh] w-[min(95vw,36rem)] rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40">
    <h2 id={title} className="text-lg font-semibold text-navy">Edit stock movement</h2>
    <p className="mb-4 text-sm text-gray-600">{label}</p>
    {statusError && <p role="status" className="text-sm text-gray-600">Posting status unavailable. {statusError}</p>}
    {movements.length ? <form onSubmit={save} className="space-y-4">
      <fieldset disabled={saving} className="space-y-3">
        <label className="block text-sm">Movement
          <select className={ENTRY_INPUT} required value={movementId} onChange={event => {
            const selected = movements.find(row => row.id === event.target.value);
            setMovement(event.target.value);
            setDate(selected?.date ?? '');
            setQuantity(selected ? String(selected.quantity) : '');
            setReason('');
            setError('');
          }}>
            <option value="">Select a Stock IN or Stock OUT entry</option>
            {movements.map(row => <option key={row.id} value={row.id}>
              {formatDisplayDate(row.date)} · {row.type} · {row.quantity} {row.unit} · {row.reference || row.id}
            </option>)}
          </select>
        </label>
        {movement && <p className="text-sm text-gray-600">
          Batch: {movement.batch || 'Reference stock'} ? AccountERP valuation: {posting ?? 'Unknown'}
        </p>}
        {linked ? <p className="text-sm text-gray-600">Correct this linked movement in its source workflow.
          {recordSource && <> <Link to={recordSource.path} className="underline">Open {recordSource.label}</Link></>}
        </p> : protectedPosting ? <p className="text-sm text-gray-600">
          Review this movement in <Link to="/account-erp" className="underline">AccountERP</Link> before correcting posted stock.
        </p> : movement && <>
          <label className="block text-sm">Correct date
            <DateInput required className={ENTRY_INPUT} value={date} onValueChange={setDate} />
          </label>
          <label className="block text-sm">Correct quantity ({movement.unit})
            <NumberInput min="0.000001" step="0.000001" required className={ENTRY_INPUT} value={quantity}
              onChange={event => setQuantity(event.target.value)} />
          </label>
          <label className="block text-sm">Reason for correction
            <textarea required maxLength={500} className={ENTRY_INPUT} value={reason} onChange={event => setReason(event.target.value)} />
          </label>
          {movement.lastCorrection && <p className="text-xs text-gray-600">Last correction: {movement.lastCorrection.reason}</p>}
        </>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={saving} onClick={onClose}>Close</button>
        <button type="submit" disabled={!movement || Boolean(linked) || protectedPosting || saving}
          className="rounded bg-navy px-4 py-2 text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save correction'}</button>
      </div>
    </form> : <div className="space-y-3">
      <p>No Stock IN or Stock OUT entries for this product in the selected dates.</p>
      <button type="button" onClick={onClose}>Close</button>
    </div>}
  </dialog>;
}
