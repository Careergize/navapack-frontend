export const standardParents:Record<string,string>={
  'Current Assets':'Assets','Fixed Assets':'Assets','Investments':'Assets','Misc. Expenses (ASSET)':'Assets',
  'Bank Accounts':'Current Assets','Cash-in-Hand':'Current Assets','Deposits (Asset)':'Current Assets',
  'Loans & Advances (Asset)':'Current Assets','Stock-in-Hand':'Current Assets','Sundry Debtors':'Current Assets',
  'Finished Goods':'Stock-in-Hand','Current Liabilities':'Liabilities','Loans (Liability)':'Liabilities',
  'Duties & Taxes':'Current Liabilities','Provisions':'Current Liabilities','Sundry Creditors':'Current Liabilities',
  'Bank OD A/c':'Loans (Liability)','Bank OCC A/c':'Loans (Liability)','Secured Loans':'Loans (Liability)',
  'Unsecured Loans':'Loans (Liability)','Capital Account':'Equity','Branch / Divisions':'Equity','Reserves & Surplus':'Capital Account',
};
export const controlGroups:Record<string,string>={'1100':'Cash-in-Hand','1200':'Bank Accounts','1300':'Sundry Debtors',
  '1400':'Stock-in-Hand','1500':'Current Assets','1600':'Stock-in-Hand','2100':'Sundry Creditors',
  '2200':'Duties & Taxes','2300':'Current Liabilities'};
