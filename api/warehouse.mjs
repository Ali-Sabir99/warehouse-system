
// Warehouse Management System
// Vercel Gateway V2.4.2
// Configuration: Vercel Environment Variables

const UPSTREAM_VERSION = '2.4.0';
const VERSION = '2.4.2';

/*************************************************
 * معالجة الاستجابة
 *************************************************/

function reply(data, status = 200) {

  return new Response(JSON.stringify(data), {

    status,

    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }

  });

}


/*************************************************
 * معالجة الأخطاء
 *************************************************/

function fail(message, code, status = 502, extra = {}) {

  return reply({

    success: false,
    message,
    code,
    gatewayVersion: VERSION,
    ...extra

  }, status);

}


/*************************************************
 * الاتصال بخادم Google Apps Script
 *************************************************/

async function send(payload) {

  const key =
    process.env.WAREHOUSE_API_KEY?.trim();

  if (!key) {

    return fail(
      'لم تتم إضافة WAREHOUSE_API_KEY في Vercel',
      'KEY_MISSING',
      503
    );

  }

  const configuredUrl =
    process.env.WAREHOUSE_API_URL?.trim();

  if (!configuredUrl) {

    return fail(
      'لم تتم إضافة WAREHOUSE_API_URL في Vercel',
      'URL_MISSING',
      503
    );

  }

  let URL_STORE;

  /***********************************************
   * التحقق من رابط Apps Script
   ***********************************************/

  try {

    const u = new URL(configuredUrl);

    if (

      u.origin !== 'https://script.google.com' ||

      u.username ||

      u.password ||

      u.search ||

      u.hash ||

      !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)

    ) {

      throw new Error();

    }

    URL_STORE = u.toString();

  } catch {

    return fail(

      'WAREHOUSE_API_URL يجب أن يكون رابط نشر Apps Script ينتهي بـ /exec',

      'URL_INVALID',

      503

    );

  }


  /***********************************************
   * إرسال الطلب مع المفتاح السري
   ***********************************************/

  try {

    const signal = AbortSignal.timeout(40000);

    let response = await fetch(URL_STORE, {

      method: 'POST',

      headers: {

        'Content-Type': 'text/plain;charset=UTF-8',

        'Accept': 'application/json'

      },

      body: JSON.stringify({

        ...payload,

        gatewayKey: key

      }),

      redirect: 'manual',

      signal

    });

    let current = URL_STORE;


    /*********************************************
     * معالجة إعادة توجيه Google
     *********************************************/

    for (

      let i = 0;

      [301, 302, 303, 307, 308].includes(response.status);

      i++

    ) {

      if (i >= 5) {

        return fail(

          'إعادة توجيه متكررة',

          'REDIRECT_LIMIT'

        );

      }

      const location =
        response.headers.get('location');

      if (!location) {

        return fail(

          'رابط إعادة التوجيه مفقود',

          'REDIRECT_MISSING'

        );

      }

      const next = new URL(location, current);

      if (

        next.protocol !== 'https:' ||

        next.hostname !== 'script.googleusercontent.com' ||

        next.port

      ) {

        return fail(

          'Google أعاد التوجيه إلى نطاق غير متوقع',

          'REDIRECT_HOST',

          502,

          {

            upstreamStatus: response.status,

            upstreamHost: next.hostname

          }

        );

      }

      if (

        i === 0 &&

        [307, 308].includes(response.status)

      ) {

        return fail(

          'تحقق من حالة العملية قبل تكرارها',

          'POST_REDIRECT'

        );

      }

      current = next.toString();

      response = await fetch(current, {

        method: 'GET',

        headers: {

          Accept: 'application/json'

        },

        redirect: 'manual',

        signal

      });

    }


    /*********************************************
     * قراءة استجابة الخادم
     *********************************************/

    let data;

    try {

      data = JSON.parse(
        await response.text()
      );

    } catch {

      return fail(

        'Google لم يرجع بيانات JSON',

        'UPSTREAM_NOT_JSON',

        502,

        {

          upstreamStatus: response.status,

          upstreamHost: new URL(current).hostname,

          contentType:
            response.headers.get('content-type')

        }

      );

    }


    /*********************************************
     * التحقق من الاستجابة
     *********************************************/

    if (

      !response.ok ||

      !data ||

      typeof data.success !== 'boolean'

    ) {

      return fail(

        'استجابة غير متوافقة من Google',

        'UPSTREAM_RESPONSE',

        502,

        {

          upstreamStatus: response.status

        }

      );

    }


    /*********************************************
     * التحقق من المفتاح
     *********************************************/

    if (data.code === 'GATEWAY_KEY_INVALID') {

      return fail(

        'مفتاح Apps Script لا يطابق مفتاح Vercel',

        'KEY_INVALID',

        502

      );

    }


    /*********************************************
     * اختبار الاتصال وإصدار الخادم
     *********************************************/

    if (payload.action === 'gatewayPing') {

      if (

        !data.success ||

        data.version !== UPSTREAM_VERSION ||

        data.keyVerified !== true

      ) {

        return fail(

          'تحقق من نشر Apps Script V2.4',

          'UPSTREAM_VERSION',

          502,

          {

            upstreamVersion: data.version || null

          }

        );

      }

      return reply({

        success: true,

        version: UPSTREAM_VERSION,

        gatewayVersion: VERSION,

        keyVerified: true,

        message: 'Warehouse API Connected'

      });

    }

    return reply(data);

  } catch (e) {

    return fail(

      e.name === 'TimeoutError' ||

      e.name === 'AbortError'

        ? 'انتهت مهلة الاتصال بخادم Google'

        : 'تعذر الاتصال بخادم Google',

      'UPSTREAM_NETWORK'

    );

  }

}


/*************************************************
 * GET - اختبار الاتصال
 *************************************************/

export async function GET() {

  return send({

    action: 'gatewayPing'

  });

}


/*************************************************
 * POST - تنفيذ عمليات النظام
 *************************************************/

export async function POST(request) {

  const origin =
    request.headers.get('origin');

  if (

    origin &&

    origin !== new URL(request.url).origin

  ) {

    return fail(

      'مصدر طلب غير مسموح',

      'ORIGIN',

      403

    );

  }

  let payload;

  try {

    const raw = await request.text();

    if (!raw || raw.length > 30000) {

      throw new Error();

    }

    payload = JSON.parse(raw);

    if (

      !payload ||

      Array.isArray(payload) ||

      typeof payload.action !== 'string'

    ) {

      throw new Error();

    }

  } catch {

    return fail(

      'طلب غير صالح',

      'BAD_REQUEST',

      400

    );

  }

  return send(payload);

}

/*************************************************
 * END - Vercel Gateway V2.4.2
 *************************************************/
