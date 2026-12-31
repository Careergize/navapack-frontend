import { SALES_VIEW_ROLES } from '@erp/lib/salesManagement';
import { AppShellFrame } from './AppShellFrame';
import { WorkspaceBack } from './WorkspaceBack';
import { QC_VIEW_ROLES, isQCRole } from '@erp/lib/quality';
import { useSharedEntriesPending } from '@erp/context/SharedEntriesContext';
import { QC_SECTIONS } from '@erp/pages/Quality/QualityPage';
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  FileText,
  ClipboardList,
  Boxes,
  Package,
  Recycle,
  Calculator,
  Search,
  ShoppingCart,
  Factory,
  Truck,
  Settings,
} from "lucide-react";
import { useAuth } from "@erp/context/AuthContext";
import type { Role, User } from "@erp/types";
import { SalesNavigation } from '@erp/pages/Sales/SalesNavigation';
import { useFinanceAccess } from '@erp/context/FinanceAccessContext';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/machines", label: "Machines", icon: Settings, roles: ["admin", "store_keeper", "production_manager", "production_operator", "project_manager", "accounts", "receptionist"] },
  { to: "/machine-preventives", label: "Machine Preventives", icon: ClipboardList, roles: ["admin", "store_keeper", "production_manager", "production_operator", "project_manager", "accounts", "receptionist"] },
  { to: "/machine-production", label: "Machine Production & Waste", icon: ClipboardList, roles: ["admin", "store_keeper", "production_manager", "production_operator", "project_manager", "accounts"] },
  { to: "/account-erp", label: "AccountERP", icon: Calculator, roles: ["admin", "accounts", "project_manager", "production_manager"] },
  { to: "/activity-history", label: "Entry History", icon: ClipboardList, roles: ["admin", "project_manager", "production_manager", "accounts"] },
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["project_manager", "receptionist", "production_manager", "store_keeper", "production_operator", "recycling_operator", "accounts", "admin"] },
  { to: "/purchase-orders", label: "Purchase Orders", icon: FileText, roles: ["admin", "store_keeper", "project_manager", "production_manager", "accounts"] },
  { to: "/sales-orders", label: "Sales Orders", icon: FileText, roles: ["receptionist", "admin", "project_manager", "production_manager"] },
  { to: "/goods-received-notes", label: "Goods Received Notes", icon: ClipboardList, roles: ["admin", "store_keeper", "project_manager", "production_manager", "accounts"] },
  { to: "/production-models", label: "Product Models", icon: Settings, roles: ["admin", "receptionist", "production_manager"] },
  { to: "/production-processes", label: "Processes & Machines", icon: Settings, roles: ["admin", "receptionist", "production_manager"] },
  { to: "/procurement", label: "Procurement Planner", icon: ClipboardList, roles: ["admin", "store_keeper", "production_manager", "project_manager", "accounts"] },
  { to: "/quotations", label: "Quotations", icon: FileText, roles: ["project_manager", "receptionist", "accounts", "production_manager", "admin"] },
  { to: "/qc", label: "Quality Control", icon: ClipboardList, roles: QC_VIEW_ROLES },
  { to: "/job-cards", label: "Job Cards", icon: ClipboardList, roles: ["receptionist", "production_manager", "store_keeper", "production_operator", "admin"] },
  { to: "/stock", label: "Finished Goods", icon: Boxes, roles: ["store_keeper", "admin"] },
  { to: "/stock/work-in-progress", label: "Work in Progress", icon: Boxes, roles: ["admin", "project_manager", "production_manager"] },
  { to: "/raw-materials", label: "Raw Material", icon: Package, roles: ["store_keeper", "admin"] },
  { to: "/spares", label: "Spares", icon: Package, roles: ["store_keeper", "admin"] },
  { to: "/consumables", label: "Consumables", icon: Package, roles: ["store_keeper", "admin"] },
  { to: "/recycling", label: "Recycling", icon: Recycle, roles: ["recycling_operator", "store_keeper", "production_manager", "project_manager", "admin"] },
  { to: "/costing", label: "Costing", icon: Calculator, roles: ["accounts", "admin"] },
  { to: "/production-cost-review", label: "Production cost review", icon: Calculator, roles: ["accounts", "admin", "production_manager", "receptionist"] },
  { to: "/track-trace", label: "Track & Trace", icon: Search, roles: ["receptionist", "production_manager", "store_keeper", "production_operator", "recycling_operator", "accounts", "admin"] },
  { to: "/masters", label: "Masters", icon: Settings, roles: ["admin"] },
];

const FINANCE_NAV_ITEMS: NavItem[] = [
  { to: "/machines", label: "Machines", icon: Settings, roles: ["accounts"] },
  { to: "/machine-preventives", label: "Machine Preventives", icon: ClipboardList, roles: ["accounts"] },
  { to: "/machine-production", label: "Machine Production & Waste", icon: ClipboardList, roles: ["accounts"] },
  { to: "/account-erp", label: "AccountERP", icon: Calculator, roles: ["accounts"] },
  { to: "/activity-history", label: "Entry History", icon: ClipboardList, roles: ["accounts"] },
  { to: "/", label: "Finance Dashboard", icon: LayoutDashboard, roles: ["accounts"] },
  { to: "/purchase-orders", label: "Purchase Orders", icon: FileText, roles: ["accounts"] },
  { to: "/sales-orders", label: "Sales Orders", icon: FileText, roles: ["accounts"] },
  { to: "/goods-received-notes", label: "Goods Received Notes", icon: ClipboardList, roles: ["accounts"] },
  { to: "/procurement", label: "Procurement Planner", icon: ClipboardList, roles: ["accounts"] },
  { to: "/spares", label: "Spares", icon: Package, roles: ["accounts"] },
  { to: "/consumables", label: "Consumables", icon: Package, roles: ["accounts"] },
  { to: "/costing", label: "Costing", icon: Calculator, roles: ["accounts"] },
  { to: "/production-cost-review", label: "Production cost review", icon: Calculator, roles: ["accounts"] },
  { to: "/masters", label: "Masters", icon: Settings, roles: ["accounts"] },
  { to: "/finance/quality", label: "Quality summary", icon: ClipboardList, roles: ["accounts"] },
  { to: "/quotations", label: "Quotations", icon: FileText, roles: ["accounts"] },
  { to: "/raw-materials", label: "Raw Materials", icon: Package, roles: ["accounts"] },
  { to: "/recycling", label: "Recycling", icon: Recycle, roles: ["accounts"] },
  { to: "/stock", label: "Finished Goods", icon: Boxes, roles: ["accounts"] },
  { to: "/track-trace", label: "Track & Trace", icon: Search, roles: ["accounts"] },
];

const NAV_GROUPS = [
  { label: "Overview", routes: ["/", "/activity-history"] },
  { label: "Configuration", routes: ["/masters", "/production-models", "/production-processes"] },
  { label: "Sales", routes: ["/quotations", "/sales-orders", "/job-cards"] },
  { label: "Procurement", routes: ["/procurement", "/purchase-orders", "/goods-received-notes"] },
  { label: "Production", routes: ["/qc", "/finance/quality"] },
  { label: "Inventory", routes: ["/stock", "/stock/work-in-progress", "/raw-materials", "/machines", "/machine-preventives", "/machine-production", "/spares", "/consumables", "/recycling"] },
  { label: "Finance & Tracking", routes: ["/account-erp", "/costing", "/track-trace"] },
];

function getNavItems(user?: User | null): NavItem[] {
  if (isQCRole(user?.role)) {
    return [
      { to: "/qc", label: "QC Dashboard", icon: LayoutDashboard, roles: QC_VIEW_ROLES },
      ...QC_SECTIONS.map(([key, label]) => ({
        to: `/qc/${key}`,
        label,
        icon: ClipboardList,
        roles: QC_VIEW_ROLES,
      })),
    ];
  }

  if (user?.role === "accounts") {
    return FINANCE_NAV_ITEMS;
  }

  return NAV_ITEMS.filter((item) => !user || item.roles.includes(user.role));
}

export function AppShell() {
  const { pathname, key } = useLocation();
  const pendingSaves = useSharedEntriesPending();
  const { user, logout } = useAuth();
  const finance = useFinanceAccess();
  const items = getNavItems(user);
  const groups = isQCRole(user?.role)
    ? [{ label: "Quality Control", items }, { label: "Sales", items: [] }]
    : NAV_GROUPS.map(group => ({
      label: group.label,
      items: group.routes.flatMap(route => items.filter(item => item.to === route)),
    })).filter(group => group.items.length > 0);
  if (!finance.loading && !finance.error && finance.access?.entitled) {
    groups.push({ label: 'Finance & Accounts', items: [{ to: '/finance/erpnext', label: 'Finance & Accounts', icon: Calculator, roles: [] }] });
  }

  const railIcons: Record<string, typeof LayoutDashboard> = {
    Overview: LayoutDashboard, Configuration: Settings, Sales: ShoppingCart,
    Procurement: Truck, Production: Factory, Inventory: Boxes,
    'Finance & Tracking': Calculator, 'Finance & Accounts': Calculator, 'Quality Control': ClipboardList,
  };

  const searchItems = groups.flatMap(group => group.items.map(({ to, label }) => ({ to, label })));
  if (user?.role && SALES_VIEW_ROLES.includes(user.role)) searchItems.push({ to: '/sales', label: 'Sales workspace' });

  if (pathname === '/account-erp' || pathname === '/finance' || (pathname === '/' && user?.role === 'accounts')) return <div className="prime-application"><Outlet /></div>;

  return <AppShellFrame navigationKey={key} searchItems={searchItems} contentTools={<WorkspaceBack items={searchItems} />}
    groups={groups.map(group => ({
      label: group.label,
      icon: railIcons[group.label] ?? LayoutDashboard,
      active: group.items.some(({ to }) => pathname === to || (to !== '/' && pathname.startsWith(to + '/')))
        || (group.label === 'Sales' && (pathname === '/sales' || pathname.startsWith('/sales/'))),
      links: <>
        {group.label === 'Sales' && <SalesNavigation role={user?.role} />}
        {group.items.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/' || to === '/qc'} className="sidebar-nav-link">
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </>,
    }))}
    workspaceLabel={user?.role === 'accounts' ? 'NavaPack Finance' : 'NavaPack Operations'}
    displayName={user?.name} roleLabel={user?.role.replace('_', ' ')}
    onExit={logout} pendingSaves={pendingSaves}
  ><Outlet /></AppShellFrame>;
}
