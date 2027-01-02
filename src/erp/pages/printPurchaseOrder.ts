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
  const rows=data.lines.map((line,index)=>`<tr><td class="center">${index+1}</td><td>${display(line.description)}</td><td class="right">${line.quantity}</td><td class="center">${display(line.unit)}</td><td class="right">${money(line.price)}</td><td class="right">${money(line.amount)}</td></tr>`).join('');
  const deliveryDetails=[
    `Payment: ${display(data.paymentTerms||'As agreed')}`,
    `Expected delivery: ${data.deliveryDate?display(poDisplayDate(data.deliveryDate)):'To be agreed'}`,
    data.deliveryAddress?`Deliver to: ${display(data.deliveryAddress)}`:'',
  ].filter(Boolean).map(line=>`<p>${line}</p>`).join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Purchase Order ${display(data.orderNumber)}</title><style>
    @page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#202428;font:9pt Arial,sans-serif}.sheet{max-width:190mm;margin:0 auto}
    .title{border:1px solid #303236;text-align:center;font-weight:700;font-size:11pt;padding:2mm 0}.identity{display:grid;grid-template-columns:1fr 1fr;border:1px solid #303236;border-top:0}.identity>section{padding:3mm;min-height:67mm}.identity>section+section{border-left:1px solid #303236}.logo{display:block;width:80mm;max-height:15mm;object-fit:contain;object-position:left center;margin-bottom:3mm}.identity p{margin:1mm 0;line-height:1.3}.identity strong{font-weight:700}.meta{border-spacing:0;margin-bottom:3mm}.meta td{padding:0 2mm 1.2mm 0;vertical-align:top}.meta td:first-child{font-weight:700;white-space:nowrap;width:22mm}.to{margin-top:4mm}
    table.items{width:100%;border-collapse:collapse;table-layout:fixed}.items th,.items td{border:1px solid #303236;border-top:0;padding:2mm 1.5mm;vertical-align:top;overflow-wrap:anywhere}.items th{text-align:left;font-weight:700}.items td.center{text-align:center}.items td.right{text-align:right;white-space:nowrap}.items tr{break-inside:avoid}.items thead{display:table-header-group}
    .totals{width:100%;border-collapse:collapse}.totals td{border:1px solid #303236;border-top:0;padding:2mm;height:9mm}.totals td:last-child{text-align:right;width:17%}.words{border:1px solid #303236;border-top:0;padding:2mm;font-weight:700;overflow-wrap:anywhere}
    .lower{display:grid;grid-template-columns:1fr 1fr}.lower>section{border:1px solid #303236;border-top:0;padding:2mm;min-height:43mm}.lower>section+section{border-left:0}.lower h2{font-size:9.5pt;text-align:center;margin:0 0 3mm}.lower p{margin:1mm 0;overflow-wrap:anywhere}.seal{display:flex;flex-direction:column;align-items:center}.seal .space{flex:1;min-height:23mm;width:100%}.seal .name{font-size:8pt}.seal .line{border-top:1px solid #303236;width:55%;margin-top:2mm}
    .terms{border:1px solid #303236;border-top:0;min-height:13mm;padding:2mm;overflow-wrap:anywhere}.terms strong{display:block;margin-bottom:1mm}.footer{display:flex;justify-content:space-between;margin-top:3mm;font-size:7pt}
    @media screen{body{background:#e9edf1;padding:10mm}.sheet{background:#fff;padding:12mm;box-shadow:0 4px 24px #999}}@media print{.sheet{max-width:none}}
  </style></head><body><main class="sheet">
    <div class="title">PURCHASE ORDER</div><div class="identity"><section><img class="logo" src="${location.origin}/erp-assets/Nava-logo.png" alt="NavaPack logo"><p><strong>${display(company.tradingName)}</strong></p>${company.legalName&&company.legalName!==company.tradingName?`<p>(REGD. NAME: ${display(company.legalName)})</p>`:''}<p>${data.buyerAddress.map(display).join('<br>')}</p><p>${data.buyerPhone?`Mob: ${display(data.buyerPhone)}`:''}</p><p>${display(data.buyerEmail)}</p><p><strong>${data.buyerTin?`TIN: ${display(data.buyerTin)}`:''}</strong></p></section>
    <section><table class="meta"><tr><td>Date:</td><td>${display(poDisplayDate(data.orderDate))}</td></tr><tr><td>No:</td><td><strong>${display(data.orderNumber)}</strong></td></tr><tr><td>PFI Ref:</td><td>${display(data.supplierReference)}</td></tr><tr><td>Delivery:</td><td>${data.deliveryDate?display(poDisplayDate(data.deliveryDate)):'To be agreed'}</td></tr></table><div class="to"><p><strong>To:</strong></p><p><strong>${display(data.vendorName)}</strong></p><p>${data.vendorAddress.map(display).join('<br>')}</p><p>${data.vendorContact?`Contact: ${display(data.vendorContact)}`:''}</p></div></section></div>
    <table class="items"><colgroup><col style="width:7%"><col style="width:39%"><col style="width:9%"><col style="width:8%"><col style="width:20%"><col style="width:17%"></colgroup><thead><tr><th>Item #</th><th>Particulars</th><th>Qty</th><th>Unit</th><th>Unit Price (${display(data.currency)})</th><th>Amount (${display(data.currency)})</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="totals"><tr><td>Subtotal (${display(data.currency)})</td><td>${money(data.subtotal)}</td></tr><tr><td>VAT 18%</td><td>${money(data.vat)}</td></tr><tr><td><strong>Total Amount inclusive VAT 18% (${display(data.currency)})</strong></td><td><strong>${money(data.net)}</strong></td></tr></table>
    <div class="words">Amount in Words: ${display(data.amountWords)}</div><div class="lower"><section><h2>Order &amp; Delivery Details</h2>${deliveryDetails}</section><section class="seal"><h2>Authorised Signatory / Company Seal</h2><div class="space"></div>${data.signatory?`<div class="name">${display(data.signatory)}</div>`:''}<div class="line"></div></section></div>
    <div class="terms"><strong>Terms &amp; Conditions</strong>${display(data.notes||'As stated in this purchase order.')}</div><div class="footer"><span>${display(data.orderNumber)}</span><span>Purchase Order</span></div>
  </main></body></html>`;
  popup.document.open();
  popup.addEventListener('load',()=>{window.setTimeout(()=>{if(!popup.closed){popup.focus();popup.print();}},250);},{once:true});
  popup.document.write(html);popup.document.close();
}
