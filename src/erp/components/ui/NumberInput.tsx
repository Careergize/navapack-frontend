import { useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentPropsWithRef } from 'react';

type InputProps = ComponentPropsWithRef<'input'>;

const NUMERIC_DRAFT = /^-?(?:\d+(?:\.\d*)?|\.\d*)(?:[eE][+-]?\d*)?$|^-?$/;
const NUMBER = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function parseNumericText(value: string): number {
  if (!NUMBER.test(value)) return NaN;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

export function NumberInput({ type = 'number', ...props }: InputProps) {
  if (type !== 'number') return <input type={type} {...props} />;
  return <NumericTextInput {...props} />;
}

function NumericTextInput({
  ref, min, max, step, inputMode, value, defaultValue, onChange, onBlur, ...props
}: InputProps) {
  const input = useRef<HTMLInputElement>(null);
  const validator = useRef<HTMLInputElement>(null);
  const [edited, setEdited] = useState<{ text: string; previousValue: InputProps['value'] }>();
  useImperativeHandle(ref, () => input.current!, []);

  function validate(element: HTMLInputElement) {
    if (!validator.current) {
      validator.current = element.ownerDocument.createElement('input');
      validator.current.type = 'number';
    }
    // Use native numeric constraints on a detached input. The visible field is text.
    const numeric = validator.current;
    numeric.min = min === undefined ? '' : String(min);
    numeric.max = max === undefined ? '' : String(max);
    numeric.step = step === undefined ? '' : String(step);
    if (defaultValue === undefined) numeric.removeAttribute('value');
    else numeric.defaultValue = String(defaultValue);

    const number = parseNumericText(element.value);
    numeric.value = Number.isFinite(number) ? String(number) : '';
    element.setCustomValidity(element.value && !numeric.value ? 'Enter a valid number.' : numeric.validationMessage);
  }

  useLayoutEffect(() => {
    if (input.current) validate(input.current);
  });

  useLayoutEffect(() => {
    const element = input.current;
    const form = element?.form;
    if (value !== undefined || !element || !form) return;

    const reset = (event: Event) => queueMicrotask(() => {
      if (event.defaultPrevented || input.current !== element) return;
      setEdited(undefined);
      validate(element);
    });
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [value, defaultValue, min, max, step, props.form]);

  const parsed = edited ? parseNumericText(edited.text) : NaN;
  const matchesEdit = edited && value !== undefined && (
    Object.is(value, edited.previousValue) || Object.is(value, parsed)
    || (value === '' && Number.isNaN(parsed)) || (value === 0 && edited.text === '')
  );
  const normalizedValue = typeof value === 'number' && !Number.isFinite(value) ? '' : value;
  const displayed = matchesEdit ? edited.text : normalizedValue;

  return <input {...props}
    ref={input}
    type="text"
    data-numeric-input=""
    inputMode={inputMode ?? (step === '1' || step === 1 ? 'numeric' : 'decimal')}
    value={displayed}
    defaultValue={defaultValue}
    onChange={event => {
      const text = event.currentTarget.value;
      if (text.length && !NUMERIC_DRAFT.test(text)) {
        if (value === undefined) event.currentTarget.value = edited?.text ?? String(defaultValue ?? '');
        return;
      }
      setEdited({ text, previousValue: value });
      validate(event.currentTarget);
      onChange?.(event);
    }}
    onBlur={event => {
      if (value !== undefined && Number.isFinite(parseNumericText(event.currentTarget.value))) {
        setEdited(undefined);
      }
      onBlur?.(event);
    }}
  />;
}
