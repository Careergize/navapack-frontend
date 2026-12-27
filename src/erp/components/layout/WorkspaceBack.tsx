import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

export function WorkspaceBack({ items }: { items: {to: string; label: string}[] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const history = useRef(new Set<number>());
  const [backKey, setBackKey] = useState<string>();

  useEffect(() => {
    const index: unknown = window.history.state?.idx;
    if (typeof index !== 'number') return;
    setBackKey(history.current.has(index - 1) ? location.key : undefined);
    history.current.add(index);
  }, [location.key]);

  const anchor = useRef<HTMLDivElement>(null);
  const [destination] = useState(() => document.createElement('div'));

  useLayoutEffect(() => {
    const placeholder = anchor.current;
    if (!placeholder) return;
    const main = placeholder.closest('main');
    const place = () => {
      const heading = main?.querySelector('h1');
      if (heading && heading.nextElementSibling !== destination) heading.after(destination);
      else if (!heading && destination.parentElement !== placeholder) placeholder.append(destination);
    };
    place();
    const observer = new MutationObserver(place);
    if (main) observer.observe(main, { childList: true, subtree: true });
    return () => { observer.disconnect(); destination.remove(); };
  }, [destination, location.key]);

  const [section, child, action] = location.pathname.split('/').filter(Boolean);
  if (!section) return null;

  const query = new URLSearchParams(location.search);
  let parent = '/';
  if (section === 'quotations' && action === 'edit') parent = `/${section}/${child}`;
  else if (section === 'job-cards' && child && query.get('tab') === 'costing') parent = location.pathname;
  else if ((child && section !== 'finance') || (section === 'recycling' && query.has('module'))) parent = `/${section}`;

  const sectionPath = `/${section}`;
  const sectionLabel = items.find(item => item.to === sectionPath)?.label ?? section.replaceAll('-', ' ');
  const currentLabel = items.find(item => item.to === location.pathname)?.label
    ?? (action === 'edit' ? 'Edit record' : child === 'new' ? 'New record' : child ? 'Details' : sectionLabel);
  return <><div ref={anchor} />{createPortal(<div className="erp-content-tools print:hidden">
    <nav aria-label="Breadcrumb" className="erp-content-breadcrumb">
      <Link to="/">Dashboard</Link><span aria-hidden="true">/</span>
      {child && items.some(item => item.to === sectionPath) && <><Link to={sectionPath}>{sectionLabel}</Link><span aria-hidden="true">/</span></>}
      <span aria-current="page">{currentLabel}</span>
    </nav>
    <button type="button" className="erp-back" onClick={() => {
      if (backKey === location.key) navigate(-1);
      else navigate(parent);
    }}><ArrowLeft size={16} aria-hidden="true" />Back</button>
  </div>, destination)}</>;
}
