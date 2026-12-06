// Vercel same-origin gateway. Never log request bodies or credentials.
const UPSTREAM = 'https://script.google.com/macros/s/AKfycbx_SHaK0Elqwc9Ipt_h_EeR7VSy-QppNVa_6s3pLs_Pkz5JBg_ny1ycKTzApfXDpwua9A/exec';
const headers = {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers});}
async function handler(req){
  if(!['GET','POST'].includes(req.method))return reply({success:false,message:'طريقة طلب غير مدعومة'},405);
  try{
    let body;
    if(req.method==='POST'){
      const origin=req.headers.get('origin');
      if(origin&&origin!==new URL(req.url).origin)return reply({success:false,message:'مصدر طلب غير مسموح'},403);
      if(Number(req.headers.get('content-length')||0)>30000)return reply({success:false,message:'الطلب أكبر من الحد المسموح'},413);
      body=await req.text();
      if(!body||body.length>30000)return reply({success:false,message:'طلب غير صالح'},400);
      try{const p=JSON.parse(body);if(!p||Array.isArray(p)||typeof p!=='object'||typeof p.action!=='string')throw Error();}catch{return reply({success:false,message:'طلب غير صالح'},400);}
    }
    const response=await fetch(UPSTREAM,{method:req.method,headers:req.method==='POST'?{'Content-Type':'text/plain;charset=UTF-8'}:{},body,redirect:'follow',signal:AbortSignal.timeout(45000),cache:'no-store'});
    if(!response.ok)return reply({success:false,message:'خادم Apps Script أعاد خطأ HTTP '+response.status},502);
    let data;try{data=await response.json();}catch{return reply({success:false,message:'لم يرجع Apps Script بيانات JSON. تحقق من النشر وAnyone.'},502);}
    if(!data||typeof data.success!=='boolean')return reply({success:false,message:'استجابة غير متوافقة من Apps Script'},502);
    if(req.method==='GET'&&data.version!=='2.2.0')return reply({success:false,message:'حدّث نشر Apps Script إلى V2.2',version:data.version},502);
    return reply(data);
  }catch(e){return reply({success:false,message:e.name==='TimeoutError'?'انتهت مهلة اتصال Apps Script؛ تحقق من حالة العملية قبل تكرارها.':'تعذر اتصال Vercel بخادم Apps Script.'},502);}
}

export default {fetch:handler};
