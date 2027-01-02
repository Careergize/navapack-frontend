import type { Order } from './PurchaseOrders';
import type { CompanySettings } from '@erp/lib/quotations';
import { poDisplayDate, purchaseOrderExportData } from './purchaseOrderExportData';

export async function exportPurchaseOrderExcel(order:Order,company:CompanySettings):Promise<Blob>{
  const response=await fetch('/erp-assets/purchase-order-template.xlsx');
  if(!response.ok)throw new Error('Purchase order template is unavailable. Please retry.');
  const {default:ExcelJS}=await import('exceljs');
  const book=new ExcelJS.Workbook();
  const bytes=new Uint8Array(await response.arrayBuffer());
  await book.xlsx.load(bytes as Parameters<typeof book.xlsx.load>[0]);
  const sheet=book.worksheets[0];
  if(!sheet)throw new Error('Purchase order template has no worksheet.');
  sheet.name='Purchase Order';
  const data=purchaseOrderExportData(order,company);
  const extra=Math.max(0,data.lines.length-7);
  if(extra)sheet.duplicateRow(25,extra,true);
  const totalRow=26+extra,vatRow=27+extra,netRow=28+extra;
  const set=(address:string,value:string|number)=>{sheet.getCell(address).value=value;};
  set('F2',poDisplayDate(data.orderDate));set('F3',data.orderNumber);
  set('F4',data.supplierReference);set('F5','');
  set('A8',data.buyerName);
  set('A9',data.buyerAddress[0]??'');set('A10',data.buyerAddress[1]??'');
  set('A11',data.buyerAddress.slice(2).join(', '));
  set('A13',data.buyerPhone?`Mob: ${data.buyerPhone}`:'');
  set('A14',data.buyerEmail);set('A17',data.buyerTin?`TIN: ${data.buyerTin}`:'');
  set('D8',data.vendorName);
  set('D9',data.vendorAddress[0]??'');
  set('D10',data.vendorAddress.slice(1).join(', '));
  const contactParts=data.vendorContact.split(' · ').map(part=>part.trim()).filter(Boolean);
  const email=contactParts.find(part=>part.includes('@'));
  const phone=contactParts.find(part=>!part.includes('@'));
  set('D11',email?`Email: ${email}`:data.vendorContact);
  set('D13',email&&phone?'Phone:':'');set('D14',email&&phone?phone:'');
  set('E18',`Unit Price (${data.currency})`);
  for(const [index,line] of data.lines.entries()){
    const row=19+index;
    set(`A${row}`,index+1);set(`B${row}`,line.description);
    set(`C${row}`,line.quantity);set(`D${row}`,line.unit);set(`E${row}`,line.price);
    sheet.getCell(`F${row}`).value={formula:`C${row}*E${row}`,result:line.amount};
    sheet.getCell(`B${row}`).alignment={...sheet.getCell(`B${row}`).alignment,wrapText:true};
    sheet.getRow(row).height=Math.max(32.25,Math.ceil(line.description.length/36)*15);
  }
  set(`B${totalRow}`,`TOTAL (${data.currency})`);
  set(`B${vatRow}`,'VAT-18%');
  set(`B${netRow}`,`NET TOTAL (${data.currency})`);
  sheet.getCell(`F${totalRow}`).value={formula:`SUM(F19:F${18+data.lines.length})`,result:data.subtotal};
  sheet.getCell(`F${vatRow}`).value={formula:`F${totalRow}*0.18`,result:data.vat};
  sheet.getCell(`F${netRow}`).value={formula:`SUM(F${totalRow}:F${vatRow})`,result:data.net};
  set(`A${29+extra}`,`Amount in Words ${data.currency}: ${data.amountWords}`);
  set(`A${30+extra}`,data.notes?`Notes: ${data.notes}`:'');
  set(`A${31+extra}`,`Terms of Payment: ${data.paymentTerms||'As agreed'}`);
  set(`A${32+extra}`,`Delivery Terms: ${data.deliveryDate?`Expected by ${poDisplayDate(data.deliveryDate)}`:'As agreed'}${data.deliveryAddress?` - Deliver to ${data.deliveryAddress}`:''}`);
  set(`E${32+extra}`,'Authorised Signatory / Seal');
  set(`F${32+extra}`,data.signatory);
  sheet.getCell(`E${32+extra}`).alignment={...sheet.getCell(`E${32+extra}`).alignment,vertical:'bottom',wrapText:true};
  sheet.getCell(`F${32+extra}`).alignment={...sheet.getCell(`F${32+extra}`).alignment,vertical:'bottom',wrapText:true};
  for(const row of [29+extra,30+extra,31+extra,32+extra]){
    sheet.getCell(`A${row}`).alignment={...sheet.getCell(`A${row}`).alignment,wrapText:true};
  }
  sheet.getRow(29+extra).height=Math.max(27,Math.ceil(data.amountWords.length/85)*15);
  sheet.getRow(30+extra).height=data.notes?Math.max(27,Math.ceil(data.notes.length/85)*15):19.5;
  sheet.getRow(31+extra).height=Math.max(35,Math.ceil(data.paymentTerms.length/45)*15);
  sheet.getRow(32+extra).height=Math.max(90,Math.ceil((data.deliveryAddress.length+35)/45)*15);
  sheet.pageSetup.printArea=`A1:F${32+extra}`;
  sheet.pageSetup.fitToPage=true;sheet.pageSetup.fitToWidth=1;sheet.pageSetup.fitToHeight=0;
  book.calcProperties.fullCalcOnLoad=true;
  return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
