import type { Order } from './PurchaseOrders';

export async function exportPurchaseOrderPdf(order:Order):Promise<Blob>{
  const {jsPDF}=await import('jspdf');
  const doc=new jsPDF({unit:'mm',format:'a4'});
  const width=doc.internal.pageSize.getWidth(),bottom=doc.internal.pageSize.getHeight()-18;
  let y=20;
  function nextPage(height:number){
    if(y+height>bottom){doc.addPage();y=20;}
  }
  function line(label:string,value:string){
    if(!value)return;
    doc.setFont('helvetica','bold');doc.setFontSize(10);
    nextPage(7);doc.text(label,16,y);y+=5;
    doc.setFont('helvetica','normal');
    const parts=doc.splitTextToSize(value,width-32) as string[];
    for(const part of parts){nextPage(5);doc.text(part,16,y);y+=5;}
    y+=2;
  }
  doc.setFont('helvetica','bold');doc.setFontSize(17);
  doc.text('Purchase Order',16,y);y+=9;
  doc.setFontSize(12);doc.text(order.number,16,y);y+=10;
  line('Order date',order.order_date);
  line('Supplier',order.supplier_name);
  line('Supplier reference',order.supplier_reference);
  line('Contact',order.supplier_contact);
  line('Supplier address',order.supplier_address);
  line('Delivery address',order.delivery_address);
  line('Expected delivery',order.delivery_date);
  line('Currency',order.currency);
  line('Payment terms',order.payment_terms);
  line('Notes',order.notes);
  nextPage(16);y+=4;
  doc.setFont('helvetica','bold');doc.setFontSize(10);
  doc.text('Item',16,y);doc.text('Qty',111,y);doc.text('Unit',130,y);doc.text('Unit price',149,y);doc.text('Amount',181,y,{align:'right'});y+=7;
  doc.setFont('helvetica','normal');doc.setFontSize(9);
  for(const item of order.lines){
    const description=doc.splitTextToSize(item.description,90) as string[];
    const height=Math.max(7,description.length*5+2);
    nextPage(height);
    doc.text(description,16,y);
    doc.text(String(item.quantity),111,y);
    doc.text(item.unit,130,y);
    doc.text(String(item.unit_price),149,y);
    doc.text((Number(item.quantity)*Number(item.unit_price)).toFixed(2),181,y,{align:'right'});
    y+=height;
  }
  nextPage(12);y+=3;
  doc.setFont('helvetica','bold');doc.setFontSize(11);
  doc.text(`Total before tax: ${order.currency} ${order.total}`,181,y,{align:'right'});
  return doc.output('blob');
}
