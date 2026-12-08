// Generated from go/whatsapp/index.html — do not edit by hand
const HTML = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>Prestige Projects \u2014 Kalyan West | Chat on WhatsApp</title>\n  <meta name=\"description\" content=\"Luxurious apartments in Kalyan West by Prestige Projects. Arrange a site visit and get current availability on WhatsApp.\">\n  <link rel=\"canonical\" href=\"https://www.prestigeenterprises.in/go/whatsapp\">\n  <!-- Google tag (gtag.js) \u2014 site-wide tag AW-18591260232 -->\n  <script async src=\"https://www.googletagmanager.com/gtag/js?id=AW-18591260232\"></script>\n  <script>\n    window.dataLayer = window.dataLayer || [];\n    function gtag(){ dataLayer.push(arguments); }\n    gtag('js', new Date());\n    gtag('config', 'AW-18591260232');\n    function gtag_report_conversion(url) {\n      if (window.__peWaConv) return false;\n      window.__peWaConv = 1;\n      var sent = false;\n      function go() {\n        if (sent) return;\n        sent = true;\n        if (typeof url !== 'undefined') window.location = url;\n      }\n      try {\n        gtag('event', 'conversion', {\n          'send_to': 'AW-18591260232/8aqkCMzHxsMdEMi8gKFF',\n          'event_callback': go\n        });\n      } catch (e) { go(); }\n      setTimeout(go, 1000);\n      return false;\n    }\n  </script>\n  <style>\n    body { font-family: system-ui, -apple-system, Arial, sans-serif; margin: 0; background: #f8f7f5; color: #1c1b1a; }\n    .wrap { max-width: 720px; margin: 0 auto; padding: 48px 20px; text-align: center; }\n    h1 { font-size: 28px; margin: 12px 0; }\n    p { line-height: 1.6; color: #444; }\n    .btn { display: inline-block; margin-top: 24px; padding: 16px 32px; background: #25D366; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 18px; }\n    .alt { margin-top: 16px; }\n  </style>\n</head>\n<body>\n  <div class=\"wrap\">\n    <h1>Prestige Projects \u2014 Kalyan West</h1>\n    <p>Luxurious apartments in Kalyan West. Arrange a site visit and receive current availability in Kalyan West on WhatsApp.</p>\n    <a class=\"btn\" href=\"https://wa.me/919689557788?text=Hello%20Prestige%20Projects%2C%20I%20would%20like%20to%20arrange%20a%20site%20visit%20and%20receive%20current%20availability%20in%20Kalyan%20West.\" target=\"_blank\" rel=\"noopener\" onclick=\"return gtag_report_conversion(this.href)\">Chat on WhatsApp</a>\n    <p class=\"alt\"><a href=\"https://www.prestigeenterprises.in/\">\u2190 Back to Prestige Projects website</a></p>\n  </div>\n</body>\n</html>\n";

export async function onRequestGet() {
  return new Response(HTML, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequest(context) {
  if (context.request.method === 'GET' || context.request.method === 'HEAD') {
    return onRequestGet();
  }
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
}
