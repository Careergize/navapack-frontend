import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Bell, Search, ChevronRight, LogOut, Menu, Moon, Sun } from 'lucide-react';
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { dark, toggle } = useWorkspaceTheme();
  const menuId = useId();
  const sidebarId = useId();
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const notifications = useRef<HTMLDetailsElement>(null);
  const closeTimerRef = useRef<number | undefined>(undefined);
  const openSourceRef = useRef<'click' | 'hover' | null>(null);
  const results = query.trim() ? searchItems.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase())) : [];

  function clearCloseTimer() {
    if (closeTimerRef.current !== undefined) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }
  }

  function openSidebar(source: 'click' | 'hover') {
    clearCloseTimer();
    openSourceRef.current = source;
    setSidebarOpen(true);
  }

  function closeSidebar(restoreFocus = false) {
    clearCloseTimer();
    openSourceRef.current = null;
    setSidebarOpen(false);
    if (restoreFocus) toggleRef.current?.focus();
  }

  function scheduleClose(delay: number) {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = undefined;
      openSourceRef.current = null;
      setSidebarOpen(false);
    }, delay);
  }

  useEffect(() => clearCloseTimer, []);

  useEffect(() => {
    setQuery('');
    setActiveGroup(undefined);
    if (notifications.current) notifications.current.open = false;
    closeSidebar(false);
  }, [navigationKey]);

  useEffect(() => {
    const shell = shellRef.current;
    const header = headerRef.current;
    if (!shell || !header) return;
    const updateHeight = (height: number) => {
      if (height > 0) shell.style.setProperty('--erp-header-offset', `${Math.ceil(height)}px`);
    };
    updateHeight(header.getBoundingClientRect().height);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      const height = entry?.borderBoxSize?.[0]?.blockSize ?? header.getBoundingClientRect().height;
      updateHeight(height);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (notifications.current && !notifications.current.contains(target)) notifications.current.open = false;
      if (sidebarOpen && !asideRef.current?.contains(target) && !toggleRef.current?.contains(target)) {
        closeSidebar(false);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      const focusInside = asideRef.current?.contains(document.activeElement) ?? false;
      closeSidebar(focusInside);
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  function handleToggleSidebar() {
    if (sidebarOpen) closeSidebar(false);
    else openSidebar('click');
  }

  function handleEdgeEnter(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && !sidebarOpen) openSidebar('hover');
  }

  function handleEdgeLeave(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || openSourceRef.current !== 'hover') return;
    if (event.clientX <= 12) return;
    if (event.relatedTarget instanceof Node && asideRef.current?.contains(event.relatedTarget)) return;
    scheduleClose(600);
  }

  function handleSidebarEnter(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse') clearCloseTimer();
  }

  function handleSidebarLeave(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse') scheduleClose(200);
  }

  function handleNavClick(event: MouseEvent<HTMLElement>) {
    if (event.target instanceof Element && event.target.closest('a[href]')) closeSidebar(false);
  }

  const brand = <Link to="/" className="erp-brand" aria-label="NavaPack ERP home">
    <img src="/erp-assets/Nava-logo.png" alt="NavaPack" /><span>ERP</span>
  </Link>;

  return <div ref={shellRef} className="erp-shell" data-sidebar-open={sidebarOpen}>
    <header ref={headerRef} className="erp-shell-header print:hidden">
      <div className="erp-header-inner">
        <button ref={toggleRef} type="button" className="erp-sidebar-toggle"
          aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={sidebarOpen} aria-controls={sidebarId}
          onClick={handleToggleSidebar}>
          <Menu size={20} aria-hidden="true" />
        </button>
        {brand}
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
    <div className="erp-shell-body">
      <div className="erp-sidebar-edge-trigger print:hidden" aria-hidden="true"
        onPointerEnter={handleEdgeEnter} onPointerLeave={handleEdgeLeave} />
      <div className="erp-sidebar-backdrop print:hidden" aria-hidden="true"
        data-visible={sidebarOpen} onClick={() => closeSidebar(false)} />
      <aside ref={asideRef} id={sidebarId} className="erp-navigation print:hidden"
        data-open={sidebarOpen} inert={!sidebarOpen} aria-hidden={!sidebarOpen}
        onPointerEnter={handleSidebarEnter} onPointerLeave={handleSidebarLeave}>
        <div className="erp-navigation-inner">
          <div className="erp-workspace-card">
            <p>Active workspace</p>
            <strong>{workspaceLabel}</strong>
            <a href="/login">NavaPack portal</a>
          </div>
          <nav className="erp-sidebar" aria-label="Main navigation" onClick={handleNavClick}>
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
        </div>
      </aside>
      <main className="dashboard-workspace erp-workspace">{contentTools}{children}</main>
    </div>
  </div>;
}
