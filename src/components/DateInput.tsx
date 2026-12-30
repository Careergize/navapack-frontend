import { NumberInput } from '../erp/components/ui/NumberInput';
import { CalendarDays } from 'lucide-react';
import styles from './DateInput.module.css';
import React, { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { formatDisplayDate, parseDisplayDate } from '../erp/lib/formatDisplayDate';

interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange'> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  withTime?: boolean;
}

interface FormInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  onValueChange?: (value: string) => void;
}

export function FormInput({ type, value, defaultValue, onValueChange, ...props }: FormInputProps) {
  if (type === 'date' || type === 'datetime-local') {
    return <DateInput {...props} withTime={type === 'datetime-local'}
      value={value === undefined ? undefined : String(value)}
      defaultValue={defaultValue === undefined ? undefined : String(defaultValue)}
      onValueChange={onValueChange} />;
  }
  const Input = type === 'number' ? NumberInput : 'input';
  return <Input {...props} type={type} value={value} defaultValue={defaultValue}
    onChange={onValueChange ? event => onValueChange(event.target.value) : undefined} />;
}

export function DateInput({
  value, defaultValue = '', onValueChange, withTime = false, name, min, max, ...props
}: DateInputProps) {
  const [draft, setDraft] = useState({ value, text: formatDisplayDate(value ?? defaultValue) });
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const placeholder = withTime ? 'DD/MM/YYYY HH:MM' : 'DD/MM/YYYY';
  if (draft.value !== value) setDraft({ value, text: formatDisplayDate(value) });

  const parsed = parseDisplayDate(draft.text, withTime);
  const rangeError = parsed && min && parsed < String(min)
    ? `Enter a date on or after ${formatDisplayDate(String(min))}.`
    : parsed && max && parsed > String(max)
      ? `Enter a date on or before ${formatDisplayDate(String(max))}.`
      : '';
  const error = parsed === null ? `Enter a valid date in ${placeholder} format.` : rangeError;

  useEffect(() => {
    input.current?.setCustomValidity(error);
  }, [error]);

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setDraft({ value, text: formatDisplayDate(value ?? defaultValue) });
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [value, defaultValue, props.form]);

  function update(text: string) {
    const next = parseDisplayDate(text, withTime);
    const valid = next !== null && (!next || ((!min || next >= String(min)) && (!max || next <= String(max))));
    setDraft({ value: value !== undefined && onValueChange && valid ? next : value, text });
    if (valid) onValueChange?.(next);
  }

  return <span className={styles.field}>
    <input {...props} data-calendar-text={!props.readOnly ? "" : undefined} ref={input} type="text" placeholder={placeholder} value={draft.text}
      onChange={event => update(event.target.value)} />
    <input type="hidden" name={name} value={parsed ?? ''} disabled={props.disabled} form={props.form} />
    {!props.readOnly && <>
      <input ref={picker} type={withTime ? 'datetime-local' : 'date'} tabIndex={-1} aria-hidden="true"
        className={styles.nativePicker}
        min={min} max={max} value={parsed ?? ''} disabled={props.disabled}
        onChange={event => update(formatDisplayDate(event.target.value))} />
      <button type="button" data-date-picker-trigger className={styles.trigger} aria-label="Open calendar" disabled={props.disabled}
        onClick={() => {
          try {
            if (picker.current?.showPicker) {
              picker.current.showPicker();
              return;
            }
          } catch {
            // A browser can deny the picker while still allowing typed dates.
          }
          input.current?.focus();
        }}><CalendarDays size={17} aria-hidden="true" /></button>
    </>}
  </span>;
}
