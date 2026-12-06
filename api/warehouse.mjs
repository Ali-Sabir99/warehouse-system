// Store 2 / Vercel gateway 2.4.0. Secret is in Vercel environment only.
const URL_STORE = 'https://script.google.com/macros/s/AKfycbx_SHaK0Elqwc9Ipt_h_EeR7VSy-QppNVa_6s3pLs_Pkz5JBg_ny1ycKTzApfXDpwua9A/exec';
const VERSION = '2.4.0';
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function fail(message,code,status=502,extra={}){return reply({success:false,message,code,gatewayVersion:VERSION,...extra},status);}
async function send(payload){
 const key=process.env.WAREHOUSE_API_KEY?.trim();
 if(!key)return fail('لم تتم إضافة WAREHOUSE_API_KEY في Vercel','KEY_MISSING',503);
 try{
  const signal=AbortSignal.timeout(40000);
  // Do not resend a POST to any redirect destination. Google returns a one-time GET URL.
  let response=await fetch(URL_STORE,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8','Accept':'application/json'},body:JSON.stringify({...payload,gatewayKey:key}),redirect:'manual',signal});
  let current=URL_STORE;
  for(let i=0;[301,302,303,307,308].includes(response.status);i++){
   if(i>=5)return fail('إعادة توجيه متكررة','REDIRECT_LIMIT');
   const location=response.headers.get('location');
   if(!location)return fail('رابط إعادة التوجيه مفقود','REDIRECT_MISSING');
   const next=new URL(location,current);
   if(next.protocol!=='https:'||next.hostname!=='script.googleusercontent.com'||next.port)return fail('Google أعاد التوجيه إلى نطاق غير متوقع','REDIRECT_HOST',502,{upstreamStatus:response.status,upstreamHost:next.hostname});
   if(i===0&&[307,308].includes(response.status))return fail('تحقق من حالة العملية قبل تكرارها','POST_REDIRECT');
   current=next.toString();response=await fetch(current,{method:'GET',headers:{Accept:'application/json'},redirect:'manual',signal});
  }
  let data;try{data=JSON.parse(await response.text());}catch{return fail('Google لم يرجع بيانات JSON','UPSTREAM_NOT_JSON',502,{upstreamStatus:response.status,upstreamHost:new URL(current).hostname,contentType:response.headers.get('content-type')});}
  if(!response.ok||!data||typeof data.success!=='boolean')return fail('استجابة غير متوافقة من Google','UPSTREAM_RESPONSE',502,{upstreamStatus:response.status});
  if(data.code==='GATEWAY_KEY_INVALID')return fail('مفتاح Apps Script لا يطابق مفتاح Vercel','KEY_INVALID',502);
  if(payload.action==='gatewayPing'){
   if(!data.success||data.version!==VERSION||data.keyVerified!==true)return fail('تحقق من نشر Apps Script V2.4','UPSTREAM_VERSION',502,{upstreamVersion:data.version||null});
   return reply({success:true,version:VERSION,gatewayVersion:VERSION,keyVerified:true,message:'Warehouse API Connected'});
  }
  return reply(data);
 }catch(e){return fail(e.name==='TimeoutError'||e.name==='AbortError'?'انتهت مهلة الاتصال بخادم Google':'تعذر الاتصال بخادم Google','UPSTREAM_NETWORK');}
}
export async function GET(){return send({action:'gatewayPing'});}
export async function POST(request){
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return fail('مصدر طلب غير مسموح','ORIGIN',403);
 let payload;try{const raw=await request.text();if(!raw||raw.length>30000)throw new Error();payload=JSON.parse(raw);if(!payload||Array.isArray(payload)||typeof payload.action!=='string')throw new Error();}catch{return fail('طلب غير صالح','BAD_REQUEST',400);}
 return send(payload);
}
