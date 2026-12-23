import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Bell, Search, ChevronRight, LogOut, Moon, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWorkspaceTheme } from './WorkspaceTheme';

type NavigationGroup = {
  label: string;
  icon: LucideIcon;
  active: boolean;
  links: ReactNode;
};

type AppShellFrameProps = {
  navigation?: ReactNode;
  groups?: NavigationGroup[];
  contentTools?: ReactNode;
  searchItems?: {to: string; label: string}[];
  navigationKey?: string;
  children: ReactNode;
  workspaceLabel: string;
  displayName?: string;
  roleLabel?: string;
  onExit: () => void;
  pendingSaves?: boolean;
  exitLabel?: string;
  headerLabel?: string;
};

export function AppShellFrame({
  navigation, groups = [], contentTools, searchItems = [], navigationKey, children, workspaceLabel,
  displayName, roleLabel, onExit, pendingSaves = false, exitLabel = 'Sign out', headerLabel,
}: AppShellFrameProps) {
  const [activeGroup, setActiveGroup] = useState<number>();
  const [query, setQuery] = useState("");
  const { dark, toggle } = useWorkspaceTheme();
  const menuId = useId();
  const notifications = useRef<HTMLDetailsElement>(null);
  const results = query.trim() ? searchItems.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase())) : [];

  useEffect(() => {
    setQuery('');
    setActiveGroup(undefined);
    if (notifications.current) notifications.current.open = false;
  }, [navigationKey]);

  useEffect(() => {
    function dismissNotifications(event: PointerEvent) {
      if (notifications.current && !notifications.current.contains(event.target as Node)) notifications.current.open = false;
    }
    document.addEventListener('pointerdown', dismissNotifications);
    return () => document.removeEventListener('pointerdown', dismissNotifications);
  }, []);

  const brand = <Link to="/" className="erp-brand" aria-label="NavaPack ERP home">
    <img src="/erp-assets/Nava-logo.png" alt="NavaPack" /><span>ERP</span>
  </Link>;

  return <div className="erp-shell">
    <aside className="erp-navigation print:hidden">
      <div className="erp-sidebar-brand">{brand}</div>
      <div className="erp-workspace-card">
        <p>Active workspace</p>
        <strong>{workspaceLabel}</strong>
        <a href="/login">NavaPack portal</a>
      </div>
      <nav className="erp-sidebar" aria-label="Main navigation">
            {groups.map(({ label, icon: Icon, active, links }, index) => {
              const expanded = activeGroup === undefined ? active : activeGroup === index;
              const groupId = `${menuId}-${index}`;
              return <div key={label} className="erp-sidebar-group">
                <button type="button" className="erp-sidebar-heading" aria-label={label}
                  aria-expanded={expanded} aria-controls={groupId}
                  onClick={() => setActiveGroup(expanded ? -1 : index)}>
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                  <ChevronRight size={16} aria-hidden="true" className="erp-sidebar-chevron" />
                </button>
                <div id={groupId} className="erp-sidebar-submenu" data-expanded={expanded} inert={!expanded}>
                  <div className="erp-sidebar-links">{links}</div>
                </div>
              </div>;
            })}
        {navigation && <div className="erp-sidebar-preview">{navigation}</div>}
      </nav>
    </aside>
    <div className="erp-main-panel">
      <header className="erp-shell-header print:hidden">
        <div className="erp-header-inner">
          {headerLabel && <span className="erp-header-context">{headerLabel}</span>}
        {searchItems.length > 0 && <form role="search" className="erp-global-search" onSubmit={event => {
          event.preventDefault();
          event.currentTarget.querySelector<HTMLAnchorElement>('a')?.click();
        }}>
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label="Search ERP pages" placeholder="Search ERP pages" value={query}
            onChange={event => setQuery(event.target.value)} onKeyDown={event => {
              if (event.key === 'Escape') { event.stopPropagation(); setQuery(''); }
            }} />
          {query.trim() && <div className="erp-search-results">
            {results.length ? results.slice(0, 8).map(item => <Link key={item.to} to={item.to} onClick={() => setQuery('')}>{item.label}</Link>) : <p>No matching pages</p>}
          </div>}
        </form>}
        <details ref={notifications} className="erp-account erp-notifications">
          <summary aria-label="Notifications"><Bell size={18} aria-hidden="true" /></summary>
          <div className="erp-account-menu">{pendingSaves ? 'You have pending database saves.' : 'No pending database saves.'}</div>
        </details>
        {toggle && <button type="button" aria-pressed={dark} aria-label="Dark mode" title="Dark mode"
          onClick={toggle} className="erp-theme-toggle">
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>}
          <div className="erp-account-identity">
            <span className="erp-account-avatar" aria-hidden="true">{(displayName || 'N').slice(0, 1).toUpperCase()}</span>
            <span className="erp-header-user"><strong>{displayName || 'Account'}</strong><span>{roleLabel?.replaceAll('_', ' ')}</span></span>
          </div>
          <button type="button" className="erp-sign-out" disabled={pendingSaves} onClick={onExit}
            title={pendingSaves ? 'Finish or resolve pending database saves before signing out.' : undefined}>
            <LogOut size={16} aria-hidden="true" />{exitLabel}
          </button>
        </div>
      </header>
      <main className="dashboard-workspace erp-workspace">{contentTools}{children}</main>
    </div>
  </div>;
}
