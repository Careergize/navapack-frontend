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
  const columns=[16,28,107,127,145,169,194];
  const clean=(value:string)=>value.replace(/[\u2022\u00b7]/g,';').replace(/\s+/g,' ').trim();
  const split=(value:string,width:number)=>doc.splitTextToSize(clean(value),width) as string[];
  const text=(value:string,x:number,y:number,maxWidth:number,options?:{bold?:boolean;size?:number})=>{
    if(!value)return;
    doc.setFont('helvetica',options?.bold?'bold':'normal');doc.setFontSize(options?.size??9);
    const lines=split(value,maxWidth);
    lines.forEach((line,index)=>doc.text(line,x,y+index*4.5));
  };
  const border=(x:number,y:number,w:number,h:number)=>{
    doc.setDrawColor(45,55,65);doc.setLineWidth(0.22);doc.rect(x,y,w,h);
  };
  function pageHeader(){
    doc.setFont('helvetica','bold');doc.setFontSize(15);
    doc.text('PURCHASE ORDER',105,17,{align:'center'});
    if(logo)doc.addImage(logo,'PNG',16,25,88,16.4);
    else text(company.tradingName,16,34,88,{bold:true,size:15});
    doc.setFontSize(9);
    for(const [index,[label,value]] of [
      ['Date:',poDisplayDate(data.orderDate)],['No:',data.orderNumber],
      ['PFI Ref:',data.supplierReference],['PI Date:',''],
    ].entries()){
      const y=29+index*6;
      doc.setFont('helvetica','bold');doc.text(label,135,y);
      doc.setFont('helvetica','normal');doc.text(clean(value),157,y);
    }
    text(data.buyerName,16,65,90,{bold:true,size:10});
    text(data.buyerAddress.join(', '),16,71,88);
    text(data.buyerPhone?`Mob: ${data.buyerPhone}`:'',16,88,88);
    text(data.buyerEmail,16,94,88);
    text(data.buyerTin?`TIN: ${data.buyerTin}`:'',16,106,88,{bold:true});
    text('Vendor',111,58,83,{bold:true,size:10});
    text(data.vendorName,111,65,83,{bold:true,size:10});
    text(data.vendorAddress.join(', '),111,71,83);
    text(data.vendorContact,111,92,83);
    doc.setFillColor(235,239,242);doc.rect(16,112,178,11,'F');
    for(let i=0;i<6;i++)border(columns[i],112,columns[i+1]-columns[i],11);
    doc.setFont('helvetica','bold');doc.setFontSize(8.5);
    doc.text('Item#',22,118.5,{align:'center'});
    doc.text('Particulars',31,118.5);
    doc.text('Qty',117,118.5,{align:'center'});
    doc.text('Unit',136,118.5,{align:'center'});
    doc.text(`Unit Price (${data.currency})`,157,117,{align:'center',maxWidth:23});
    doc.text('Total',181.5,118.5,{align:'center'});
    return 123;
  }
  let y=pageHeader();
  for(const [index,line] of data.lines.entries()){
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);
    const description=split(line.description,75);
    const height=Math.max(10,description.length*4.3+3);
    if(y+height>193){doc.addPage();y=pageHeader();}
    for(let i=0;i<6;i++)border(columns[i],y,columns[i+1]-columns[i],height);
    doc.text(String(index+1),22,y+6,{align:'center'});
    description.forEach((part,lineIndex)=>doc.text(part,31,y+5.5+lineIndex*4.3));
    doc.text(String(line.quantity),117,y+6,{align:'center'});
    doc.text(clean(line.unit),136,y+6,{align:'center'});
    doc.text(money(line.price),167,y+6,{align:'right'});
    doc.text(money(line.amount),191,y+6,{align:'right'});
    y+=height;
  }
  while(y<193){
    const height=Math.min(10,193-y);
    for(let i=0;i<6;i++)border(columns[i],y,columns[i+1]-columns[i],height);
    y+=height;
  }
  for(const [label,value,bold] of [
    [`TOTAL (${data.currency})`,data.subtotal,false],
    ['VAT-18%',data.vat,false],
    [`NET TOTAL (${data.currency})`,data.net,true],
  ] as const){
    border(16,y,153,9);border(169,y,25,9);
    doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(9.5);
    doc.text(label,31,y+6);doc.text(money(value),191,y+6,{align:'right'});
    y+=9;
  }
  const words=`Amount in Words ${data.currency}: ${data.amountWords}`;
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);
  const wordLines=split(words,170),wordHeight=Math.max(10,wordLines.length*4.5+3);
  border(16,y,178,wordHeight);
  wordLines.forEach((part,index)=>doc.text(part,19,y+6+index*4.5));y+=wordHeight;
  if(data.notes){
    const noteLines=split(`Notes: ${data.notes}`,170),height=noteLines.length*4.5+4;
    if(y+height+47>290){doc.addPage();y=pageHeader();}
    border(16,y,178,height);noteLines.forEach((part,index)=>doc.text(part,19,y+6+index*4.5));y+=height;
  }
  const terms=`Terms of Payment: ${data.paymentTerms||'As agreed'}`;
  const termLines=split(terms,170),termHeight=Math.max(17,termLines.length*4.5+5);
  if(y+termHeight+30>290){doc.addPage();y=pageHeader();}
  border(16,y,178,termHeight);
  doc.setFont('helvetica','bold');doc.setFontSize(8.5);
  termLines.forEach((part,index)=>doc.text(part,19,y+6+index*4.5));y+=termHeight;
  const delivery=`Delivery Terms: ${data.deliveryDate?`Expected by ${poDisplayDate(data.deliveryDate)}`:'As agreed'}${data.deliveryAddress?` · Deliver to ${data.deliveryAddress}`:''}`;
  const deliveryLines=split(delivery,122),deliveryHeight=Math.max(30,deliveryLines.length*4.5+5);
  if(y+deliveryHeight>290){doc.addPage();y=pageHeader();}
  border(16,y,128,deliveryHeight);border(144,y,50,deliveryHeight);
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);
  deliveryLines.forEach((part,index)=>doc.text(part,19,y+6+index*4.5));
  doc.setFont('helvetica','bold');doc.text('Authorised Signatory / Seal',169,y+deliveryHeight-5,{align:'center',maxWidth:47});
  text(data.signatory,147,y+deliveryHeight-11,43,{size:8});
  return doc.output('blob');
}
