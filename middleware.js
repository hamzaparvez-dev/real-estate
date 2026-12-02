export const config = { matcher: '/go/whatsapp' };

export default function middleware() {
  return new Response("<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <title>Redirecting to WhatsApp\u2026</title>\n  <!-- Google tag (gtag.js) \u2014 already added site-wide, keep this for safety if page is static -->\n  <script async src=\"https://www.googletagmanager.com/gtag/js?id=AW-18591260232\"></script>\n  <script>\n    window.dataLayer = window.dataLayer || [];\n    function gtag(){ dataLayer.push(arguments); }\n    gtag('js', new Date());\n    gtag('config', 'AW-18591260232');\n  </script>\n  <script>\n    var waUrl = \"https://wa.me/919689557788?text=Hello%20Prestige%20Projects%2C%20I%20would%20like%20to%20arrange%20a%20site%20visit%20and%20receive%20current%20availability%20in%20Kalyan%20West.\";\n    var redirected = false;\n    function goWhatsApp() {\n      if (redirected) return;\n      redirected = true;\n      window.location.href = waUrl;\n    }\n    // Fire Google Ads conversion then redirect\n    try {\n      gtag('event', 'conversion', {\n        'send_to': 'AW-18591260232/8aqkCMzHxsMdEMi8gKFF',\n        'event_callback': goWhatsApp\n      });\n    } catch (e) {\n      goWhatsApp();\n    }\n    // Fallback in case Ads tag is blocked\n    setTimeout(goWhatsApp, 1500);\n  </script>\n  <meta http-equiv=\"refresh\" content=\"2;url=https://wa.me/919689557788?text=Hello%20Prestige%20Projects%2C%20I%20would%20like%20to%20arrange%20a%20site%20visit%20and%20receive%20current%20availability%20in%20Kalyan%20West.\">\n</head>\n<body>\n  <p>Opening WhatsApp\u2026 If you are not redirected, <a href=\"https://wa.me/919689557788?text=Hello%20Prestige%20Projects%2C%20I%20would%20like%20to%20arrange%20a%20site%20visit%20and%20receive%20current%20availability%20in%20Kalyan%20West.\">click here</a>.</p>\n</body>\n</html>\n", {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
