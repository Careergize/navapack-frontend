import { ShoppingCart } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { SALES_VIEW_ROLES } from '@erp/lib/salesManagement';
import type { Role } from '@erp/types';
export function SalesNavigation({role}:{role?:Role}) {
  if(!role||!SALES_VIEW_ROLES.includes(role))return null;
  return <NavLink to="/sales" className="sidebar-nav-link"><ShoppingCart size={18} aria-hidden="true"/>Sales</NavLink>;
}
