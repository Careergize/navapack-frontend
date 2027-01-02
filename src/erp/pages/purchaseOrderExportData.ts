import type { Order } from './PurchaseOrders';
import type { CompanySettings } from '@erp/lib/quotations';
import { amountInWords } from '@erp/lib/invoices';

const roundMoney=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;

export function purchaseOrderExportData(order:Order,company:CompanySettings){
  const lines=order.lines.map(line=>({
    description:line.description,
    quantity:Number(line.quantity),
    unit:line.unit,
    price:Number(line.unit_price),
    amount:roundMoney(Number(line.quantity)*Number(line.unit_price)),
  }));
  const lineTotal=roundMoney(lines.reduce((sum,line)=>sum+line.amount,0));
  const recordedTotal=Number(order.total);
  const subtotal=Number.isFinite(recordedTotal)&&recordedTotal>=0?roundMoney(recordedTotal):lineTotal;
  const vat=roundMoney(subtotal*0.18);
  const net=roundMoney(subtotal+vat);
  const buyerAddress=company.address.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const vendorAddress=order.supplier_address.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  return {
    lines,subtotal,vat,net,currency:order.currency,
    amountWords:amountInWords(net,order.currency),
    buyerName:company.legalName||company.tradingName,
    buyerAddress,buyerPhone:company.telephone,buyerEmail:company.email,buyerTin:company.tin,
    vendorName:order.supplier_name,vendorAddress,vendorContact:order.supplier_contact,
    orderNumber:order.number,orderDate:order.order_date,supplierReference:order.supplier_reference,
    paymentTerms:order.payment_terms,deliveryDate:order.delivery_date,
    deliveryAddress:order.delivery_address,notes:order.notes,signatory:company.signatory,
  };
}

export type PurchaseOrderExportData=ReturnType<typeof purchaseOrderExportData>;

export function poDisplayDate(date:string){
  if(!date)return '';
  const parts=date.split('-');
  return parts.length===3?`${parts[2]}-${parts[1]}-${parts[0]}`:date;
}
