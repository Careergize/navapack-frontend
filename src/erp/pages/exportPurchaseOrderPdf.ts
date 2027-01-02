import type { Order } from './PurchaseOrders';
import type { CompanySettings } from '@erp/lib/quotations';
import { poDisplayDate, purchaseOrderExportData } from './purchaseOrderExportData';

const money=(value:number)=>new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);

async function logoDataUrl():Promise<string|undefined>{
  try{
    const response=await fetch('/erp-assets/Nava-logo.png');
    if(!response.ok)return undefined;
    const blob=await response.blob();
    return await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }catch{return undefined;}
}

export async function exportPurchaseOrderPdf(order:Order,company:CompanySettings):Promise<Blob>{
  const {jsPDF}=await import('jspdf');
  const doc=new jsPDF({unit:'mm',format:'a4'});
  const data=purchaseOrderExportData(order,company);
  const logo=await logoDataUrl();
  const left=16,right=194,splitAt=108;
  const columns=[16,28,97,113,127,163,194];
  const clean=(value:string)=>value.replace(/[\u2022\u00b7]/g,' - ').replace(/\s+/g,' ').trim();
  const border=(x:number,y:number,w:number,h:number)=>{doc.setDrawColor(45,49,54);doc.setLineWidth(0.22);doc.rect(x,y,w,h);};
  const wrap=(value:string,width:number,size=8.8)=>{doc.setFont('helvetica','normal');doc.setFontSize(size);return doc.splitTextToSize(clean(value),width) as string[];};
  function draw(value:string,x:number,y:number,width:number,{bold=false,size=8.8,leading=4.4}:{bold?:boolean;size?:number;leading?:number}={}){
    if(!value)return y;
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);
    const lines=doc.splitTextToSize(clean(value),width) as string[];
    lines.forEach((line,index)=>doc.text(line,x,y+index*leading));
    return y+lines.length*leading;
  }
  function pageHeader(){
    border(left,15,right-left,9);
    doc.setFont('helvetica','bold');doc.setFontSize(11);
    doc.text('PURCHASE ORDER',105,21,{align:'center'});
    if(logo)doc.addImage(logo,'PNG',20,28,80,15);
    else draw(company.tradingName,20,38,80,{bold:true,size:15});
    let buyerY=50;
    buyerY=draw(company.tradingName,19,buyerY,84,{bold:true,size:10});
    if(company.legalName&&company.legalName!==company.tradingName)
      buyerY=draw(`(REGD. NAME: ${company.legalName})`,19,buyerY+0.5,84,{size:8.3});
    buyerY=draw(data.buyerAddress.join(', '),19,buyerY+1,84);
    buyerY=draw(data.buyerPhone?`Mob: ${data.buyerPhone}`:'',19,buyerY+1,84);
    buyerY=draw(data.buyerEmail,19,buyerY+0.5,84);
    buyerY=draw(data.buyerTin?`TIN: ${data.buyerTin}`:'',19,buyerY+0.5,84,{bold:true});

    const meta:[string,string][]=[
      ['Date:',poDisplayDate(data.orderDate)],['No:',data.orderNumber],
      ['PFI Ref:',data.supplierReference],['Delivery:',data.deliveryDate?poDisplayDate(data.deliveryDate):'To be agreed'],
    ];
    let vendorY=30;
    for(const [label,value] of meta){
      draw(label,111,vendorY,25,{bold:true});
      vendorY=Math.max(vendorY+5,draw(value,137,vendorY,54)+0.5);
    }
    vendorY=draw('To:',111,vendorY+2,77,{bold:true,size:9});
    vendorY=draw(data.vendorName,111,vendorY+0.5,79,{bold:true,size:9.5});
    vendorY=draw(data.vendorAddress.join(', '),111,vendorY+1,79);
    vendorY=draw(data.vendorContact?`Contact: ${data.vendorContact}`:'',111,vendorY+1,79);
    const headerBottom=Math.max(92,buyerY+3,vendorY+3);
    border(left,24,right-left,headerBottom-24);
    doc.line(splitAt,24,splitAt,headerBottom);

    const headHeight=12;
    for(let i=0;i<6;i++)border(columns[i],headerBottom,columns[i+1]-columns[i],headHeight);
    doc.setFont('helvetica','bold');doc.setFontSize(8.5);
    doc.text('Item',22,headerBottom+5,{align:'center'});doc.text('#',22,headerBottom+9,{align:'center'});
    doc.text('Particulars',31,headerBottom+7);
    doc.text('Qty',105,headerBottom+7,{align:'center'});
    doc.text('Unit',120,headerBottom+7,{align:'center'});
    doc.text(`Unit Price (${data.currency})`,129,headerBottom+5,{maxWidth:31});
    doc.text(`Amount (${data.currency})`,165,headerBottom+5,{maxWidth:27});
    return headerBottom+headHeight;
  }

  const words=`Amount in Words: ${data.amountWords}`;
  const wordLines=wrap(words,169,8.8),wordHeight=Math.max(9,wordLines.length*4.4+3);
  const deliveryDetails=[
    data.paymentTerms?`Payment: ${data.paymentTerms}`:'Payment: As agreed',
    data.deliveryDate?`Expected delivery: ${poDisplayDate(data.deliveryDate)}`:'Expected delivery: To be agreed',
    data.deliveryAddress?`Deliver to: ${data.deliveryAddress}`:'',
  ].filter(Boolean);
  const detailLineCount=deliveryDetails.reduce((sum,value)=>sum+wrap(value,84).length,0);
  const panelHeight=Math.max(43,12+detailLineCount*4.4);
  const termsLines=wrap(data.notes||'As stated in this purchase order.',169);
  const termsHeight=Math.max(13,8+termsLines.length*4.4);
  const summaryHeight=27+wordHeight+panelHeight+termsHeight;
  const maxItemBottom=281-summaryHeight;
  let y=pageHeader();
  for(const [index,line] of data.lines.entries()){
    const description=wrap(line.description,65,8.6);
    const height=Math.max(9,description.length*4.3+2);
    if(y+height>maxItemBottom&&y>110){doc.addPage();y=pageHeader();}
    for(let i=0;i<6;i++)border(columns[i],y,columns[i+1]-columns[i],height);
    doc.setFont('helvetica','normal');doc.setFontSize(8.7);
    doc.text(String(index+1),22,y+5.5,{align:'center'});
    description.forEach((part,lineIndex)=>doc.text(part,31,y+5.3+lineIndex*4.3));
    doc.text(String(line.quantity),110.5,y+5.5,{align:'right'});
    doc.text(clean(line.unit),120,y+5.5,{align:'center'});
    doc.text(money(line.price),160.5,y+5.5,{align:'right'});
    doc.text(money(line.amount),191.5,y+5.5,{align:'right'});
    y+=height;
  }
  for(const [label,value,bold] of [
    [`Subtotal (${data.currency})`,data.subtotal,false],
    ['VAT 18%',data.vat,false],
    [`Total Amount inclusive VAT 18% (${data.currency})`,data.net,true],
  ] as const){
    border(left,y,147,9);border(163,y,31,9);
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(8.8);
    doc.text(label,19,y+6);doc.text(money(value),191,y+6,{align:'right'});y+=9;
  }
  border(left,y,178,wordHeight);
  doc.setFont('helvetica','bold');doc.setFontSize(8.8);
  wordLines.forEach((line,index)=>doc.text(line,19,y+6+index*4.4));y+=wordHeight;

  border(left,y,92,panelHeight);border(splitAt,y,86,panelHeight);
  doc.setFont('helvetica','bold');doc.setFontSize(9.5);
  doc.text('Order & Delivery Details',62,y+7,{align:'center'});
  let detailY=y+14;
  for(const value of deliveryDetails)detailY=draw(value,19,detailY,84,{size:8.8})+1;
  doc.setFont('helvetica','bold');doc.setFontSize(9.5);
  doc.text('Authorised Signatory / Company Seal',151,y+8,{align:'center',maxWidth:80});
  if(data.signatory)draw(data.signatory,116,y+panelHeight-17,74,{size:8.5});
  doc.line(128,y+panelHeight-10,174,y+panelHeight-10);
  y+=panelHeight;
  border(left,y,178,termsHeight);
  doc.setFont('helvetica','bold');doc.setFontSize(9);
  doc.text('Terms & Conditions',19,y+6);
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);
  termsLines.forEach((line,index)=>doc.text(line,19,y+11+index*4.4));

  const pages=doc.getNumberOfPages();
  for(let page=1;page<=pages;page++){
    doc.setPage(page);doc.setFont('helvetica','normal');doc.setFontSize(7.5);
    doc.text(clean(data.orderNumber),16,287);
    doc.text(`Page ${page} of ${pages}`,194,287,{align:'right'});
  }
  return doc.output('blob');
}
