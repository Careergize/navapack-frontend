import type { Order } from './PurchaseOrders';
import type { CompanySettings } from '@erp/lib/quotations';
import { poDisplayDate, purchaseOrderExportData } from './purchaseOrderExportData';

const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]??char));
const money=(value:number)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
const display=(value:string)=>escapeHtml(value||'');

export function printPurchaseOrder(order:Order,company:CompanySettings){
  const popup=window.open('','_blank','width=960,height=820');
  if(!popup)throw new Error('Allow pop-ups for this site to print the purchase order.');
  popup.opener=null;
  const data=purchaseOrderExportData(order,company);
  const rows=data.lines.map((line,index)=>`<tr><td class="center">${index+1}</td><td>${display(line.description)}</td><td class="center">${line.quantity}</td><td class="center">${display(line.unit)}</td><td class="right">${money(line.price)}</td><td class="right">${money(line.amount)}</td></tr>`).join('');
  const emptyRows=Array.from({length:Math.max(0,7-data.lines.length)},()=>'<tr class="empty"><td></td><td></td><td></td><td></td><td></td><td></td></tr>').join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Purchase Order ${display(data.orderNumber)}</title><style>
    @page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#202a36;font:10pt Arial,sans-serif}.sheet{max-width:190mm;margin:0 auto}
    h1{text-align:center;font-size:15pt;margin:1mm 0 4mm}.top{display:grid;grid-template-columns:1fr 58mm;gap:8mm;min-height:34mm}.logo{width:88mm;max-height:18mm;object-fit:contain;object-position:left center}
    .meta{border-spacing:0;font-size:9pt}.meta td{padding:1mm 0}.meta td:first-child{font-weight:bold;width:23mm}
    .people{display:grid;grid-template-columns:1fr 1fr;gap:8mm;min-height:51mm}.people strong{display:block;margin-bottom:1mm}.people p{margin:1mm 0}.tin{font-weight:bold;min-height:9mm}
    table.items{width:100%;border-collapse:collapse;table-layout:fixed}.items th,.items td{border:1px solid #35414e;padding:2mm 1.5mm;vertical-align:top;word-break:break-word}.items th{background:#e9edf1;text-align:center}.items td.center{text-align:center}.items td.right{text-align:right;white-space:nowrap}.items tbody tr{min-height:11mm}.items tbody td{height:11mm}.items tbody tr.empty td{height:11mm}.items thead{display:table-header-group}.items tr{break-inside:avoid}
    .totals{margin-left:auto;width:100%;border-collapse:collapse}.totals td{border:1px solid #35414e;padding:2mm 3mm;height:9mm}.totals td:last-child{text-align:right;width:27mm}.box{border:1px solid #35414e;border-top:0;padding:2mm 3mm;min-height:9mm;overflow-wrap:anywhere}.terms{min-height:17mm;font-weight:bold}.bottom{display:grid;grid-template-columns:1fr 53mm}.bottom>div{border:1px solid #35414e;border-top:0;padding:2mm 3mm;min-height:31mm}.bottom>div+div{border-left:0}.seal{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;text-align:center;font-weight:bold}.seal small{font-weight:normal;margin-bottom:1mm}
    @media screen{body{background:#e9edf1;padding:10mm}.sheet{background:white;padding:12mm;box-shadow:0 4px 24px #999}}@media print{.sheet{max-width:none}}
  </style></head><body><main class="sheet">
    <h1>PURCHASE ORDER</h1><div class="top"><img class="logo" src="${location.origin}/erp-assets/Nava-logo.png" alt="NavaPack logo"><table class="meta"><tr><td>Date:</td><td>${display(poDisplayDate(data.orderDate))}</td></tr><tr><td>No:</td><td>${display(data.orderNumber)}</td></tr><tr><td>PFI Ref:</td><td>${display(data.supplierReference)}</td></tr><tr><td>PI Date:</td><td></td></tr></table></div>
    <section class="people"><div><strong>${display(data.buyerName)}</strong><p>${data.buyerAddress.map(display).join('<br>')}</p><p>${data.buyerPhone?`Mob: ${display(data.buyerPhone)}`:''}</p><p>${display(data.buyerEmail)}</p></div><div><strong>Vendor</strong><strong>${display(data.vendorName)}</strong><p>${data.vendorAddress.map(display).join('<br>')}</p><p>${display(data.vendorContact)}</p></div></section>
    <div class="tin">${data.buyerTin?`TIN: ${display(data.buyerTin)}`:''}</div>
    <table class="items"><colgroup><col style="width:7%"><col style="width:44%"><col style="width:11%"><col style="width:10%"><col style="width:14%"><col style="width:14%"></colgroup><thead><tr><th>Item#</th><th>Particulars</th><th>Qty</th><th>Unit</th><th>Unit Price (${display(data.currency)})</th><th>Total</th></tr></thead><tbody>${rows}${emptyRows}</tbody></table>
    <table class="totals"><tr><td>TOTAL (${display(data.currency)})</td><td>${money(data.subtotal)}</td></tr><tr><td>VAT-18%</td><td>${money(data.vat)}</td></tr><tr><td><strong>NET TOTAL (${display(data.currency)})</strong></td><td><strong>${money(data.net)}</strong></td></tr></table>
    <div class="box">Amount in Words ${display(data.currency)}: ${display(data.amountWords)}</div>${data.notes?`<div class="box">Notes: ${display(data.notes)}</div>`:''}<div class="box terms">Terms of Payment: ${display(data.paymentTerms||'As agreed')}</div>
    <div class="bottom"><div>Delivery Terms: ${data.deliveryDate?`Expected by ${display(poDisplayDate(data.deliveryDate))}`:'As agreed'}${data.deliveryAddress?` - Deliver to ${display(data.deliveryAddress)}`:''}</div><div class="seal"><small>${display(data.signatory)}</small><span>Authorised Signatory / Company Seal</span></div></div>
  </main></body></html>`;
  popup.document.open();
  popup.addEventListener('load',()=>{window.setTimeout(()=>{if(!popup.closed){popup.focus();popup.print();}},250);},{once:true});
  popup.document.write(html);popup.document.close();
}
