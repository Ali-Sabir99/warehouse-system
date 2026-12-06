
// Warehouse API - Store 2
// Gateway V2.3

const UPSTREAM =
  "https://script.google.com/macros/s/AKfycbx_SHaK0Elqwc9Ipt_h_EeR7VSy-QppNVa_6s3pLs_Pkz5JBg_ny1ycKTzApfXDpwua9A/exec";

const VERSION = "2.3.0";

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

async function handler(req) {

  try {

    const method = req.method;

    if (!["GET", "POST"].includes(method)) {
      return reply({
        success: false,
        message: "طريقة طلب غير مدعومة"
      }, 405);
    }

    let body;

    if (method === "POST") {

      const origin = req.headers.get("origin");

      if (origin && origin !== new URL(req.url).origin) {
        return reply({
          success: false,
          message: "مصدر طلب غير مسموح"
        }, 403);
      }

      body = await req.text();

      if (!body || body.length > 30000) {
        return reply({
          success: false,
          message: "طلب غير صالح"
        }, 400);
      }

      try {

        const data = JSON.parse(body);

        if (!data || typeof data.action !== "string") {
          throw new Error();
        }

      } catch {

        return reply({
          success: false,
          message: "بيانات الطلب غير صحيحة"
        }, 400);

      }

    }

    const signal = AbortSignal.timeout(45000);

    let url = new URL(UPSTREAM);

    if (method === "GET") {
      url.searchParams.set("_wa", String(Date.now()));
    }

    let response = await fetch(url.toString(), {

      method: method,

      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        "Accept": "application/json"
      },

      body: method === "POST" ? body : undefined,

      redirect: "manual",

      cache: "no-store",

      signal

    });

    const redirects = [];

    // معالجة إعادة التوجيه من Google

    while ([301, 302, 303, 307, 308].includes(response.status)) {

      if (redirects.length >= 5) {
        return reply({
          success: false,
          message: "إعادة توجيه متكررة",
          gatewayVersion: VERSION
        }, 502);
      }

      const location = response.headers.get("location");

      if (!location) {
        return reply({
          success: false,
          message: "رابط إعادة التوجيه مفقود",
          gatewayVersion: VERSION
        }, 502);
      }

      const next = new URL(location, url);

      redirects.push({
        status: response.status,
        host: next.hostname
      });

      if (
        next.protocol !== "https:" ||
        next.hostname !== "script.googleusercontent.com"
      ) {

        return reply({
          success: false,
          message: "Google أعاد التوجيه إلى نطاق غير متوقع",
          gatewayVersion: VERSION,
          redirects
        }, 502);

      }

      if (
        method === "POST" &&
        [307, 308].includes(response.status)
      ) {

        return reply({
          success: false,
          message: "تحقق من حالة العملية قبل تكرارها",
          gatewayVersion: VERSION,
          redirects
        }, 502);

      }

      url = next;

      response = await fetch(url.toString(), {

        method: "GET",

        headers: {
          "Accept": "application/json"
        },

        redirect: "manual",

        cache: "no-store",

        signal

      });

    }

    const text = await response.text();

    let data;

    try {

      data = JSON.parse(text);

    } catch {

      return reply({

        success: false,

        message: "Google لم يرجع بيانات JSON",

        gatewayVersion: VERSION,

        upstreamStatus: response.status,

        upstreamHost: url.hostname,

        contentType: response.headers.get("content-type"),

        redirects

      }, 502);

    }

    if (
      !response.ok ||
      !data ||
      typeof data.success !== "boolean"
    ) {

      return reply({
        success: false,
        message: "استجابة غير متوافقة من الخادم",
        gatewayVersion: VERSION,
        upstreamStatus: response.status
      }, 502);

    }

    if (method === "GET") {

      if (data.version !== "2.2.0") {

        return reply({
          success: false,
          message: "إصدار Apps Script غير متوافق",
          version: data.version,
          gatewayVersion: VERSION
        }, 502);

      }

      return reply({
        ...data,
        gatewayVersion: VERSION
      });

    }

    return reply(data);

  } catch (error) {

    return reply({

      success: false,

      message:
        error.name === "TimeoutError"
        ? "انتهت مهلة الاتصال بالخادم"
        : "تعذر الاتصال بخادم Google",

      gatewayVersion: VERSION

    }, 502);

  }

}

export default {
  fetch: handler
};
