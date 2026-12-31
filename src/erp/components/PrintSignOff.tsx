import { useEffect, useState } from 'react';

const labels = { signature: 'Authorized signature', seal: 'Company seal' };
export type PrintImages = Partial<Record<keyof typeof labels, File>>;

export function PrintImageInputs({ onChange }: { onChange: (images: PrintImages) => void }) {
  const [files, setFiles] = useState<PrintImages>({});
  const [error, setError] = useState('');
  return <fieldset className="grid gap-3 print:hidden sm:grid-cols-2">
    <legend className="text-sm font-medium">Attach images for this printout</legend>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(key => <label key={key} className="text-sm">
      {labels[key]}
      <input type="file" accept="image/png,image/jpeg" className="block max-w-full" onChange={event => {
        const file = event.target.files?.[0];
        if (file && (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1024 * 1024)) {
          event.target.value = '';
          setError('Choose a PNG or JPEG up to 1 MB.');
          const next = { ...files, [key]: undefined };
          setFiles(next); onChange(next);
          return;
        }
        const next = { ...files, [key]: file };
        setError(''); setFiles(next); onChange(next);
      }} />
    </label>)}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </fieldset>;
}

export function PrintSignOff({ allowImages = false }: { allowImages?: boolean }) {
  const [files, setFiles] = useState<PrintImages>({});
  const [urls, setUrls] = useState<Partial<Record<keyof typeof labels, string>>>({});
  useEffect(() => {
    const signature = files.signature ? URL.createObjectURL(files.signature) : undefined;
    const seal = files.seal ? URL.createObjectURL(files.seal) : undefined;
    setUrls({ signature, seal });
    return () => {
      if (signature) URL.revokeObjectURL(signature);
      if (seal) URL.revokeObjectURL(seal);
    };
  }, [files]);
  return <section className="mt-6 space-y-3">
    {allowImages && <PrintImageInputs onChange={setFiles} />}
    <div className="grid break-inside-avoid grid-cols-2 gap-6 text-sm">
      {(Object.keys(labels) as (keyof typeof labels)[]).map(key =>
        <div key={key} className="min-h-20 border border-gray-400 p-2">{labels[key]}
          {urls[key] && <img src={urls[key]} alt={labels[key]} className="mt-1 h-16 w-full object-contain object-left" />}
        </div>)}
    </div>
  </section>;
}
