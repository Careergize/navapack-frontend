export const PRIME_GATEWAY = [
  { heading:'MASTERS', items:[{label:'Create',key:'c',section:'Create'},{label:'Alter',key:'a',section:'Alter'},{label:'Chart of Accounts',key:'h',section:'Chart'}] },
  { heading:'TRANSACTIONS', items:[{label:'Vouchers',key:'v',section:'Transactions'},{label:'Day Book',key:'k',section:'Analysis'}] },
  { heading:'UTILITIES', items:[{label:'Banking',key:'n',section:'Banking'}] },
  { heading:'REPORTS', items:[{label:'Balance Sheet',key:'b',section:'Reports',report:'Balance Sheet'},{label:'Profit & Loss A/c',key:'p',section:'Reports',report:'Profit & Loss'},{label:'Stock Summary',key:'s',section:'MIS',report:'Stock Summary'},{label:'Ratio Analysis',key:'r',section:'MIS',report:'Ratio Analysis'},{label:'Display More Reports',key:'d',section:'MIS'},{label:'Dashboard',key:'l',section:'Analysis',report:'dashboard'}] },
];
export const PRIME_MASTER_OPTIONS = [
  {group:'Accounting Masters',label:'Group',section:'Masters',view:'groups'},
  {group:'Accounting Masters',label:'Ledger',section:'Masters',view:'ledgers'},
  {group:'Accounting Masters',label:'Currency',section:'Masters',view:'currencies'},
  {group:'Accounting Masters',label:'Voucher Type',section:'Masters',view:'voucher-types'},
  {group:'Inventory Masters',label:'Stock Group',section:'Stock workspace',view:'group'},
  {group:'Inventory Masters',label:'Stock Category',section:'Stock workspace',view:'category'},
  {group:'Inventory Masters',label:'Stock Item',section:'Stock workspace',view:'items'},
  {group:'Inventory Masters',label:'Unit',section:'Stock workspace',view:'unit'},
  {group:'Inventory Masters',label:'Location / Godown',section:'Stock workspace',view:'godown'},
  {group:'Other Masters',label:'Cost Category',section:'Masters',view:'cost-categories'},
  {group:'Other Masters',label:'Cost Centre / Budget',section:'Planning',view:''},
];
export const gatewayItems = PRIME_GATEWAY.flatMap(group=>group.items);
export function gatewayShortcut(key:string) { return gatewayItems.find(item=>item.key===key.toLowerCase()); }
