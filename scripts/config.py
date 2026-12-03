"""Business details used across the whole site. Edit here, then run: python3 scripts/build.py"""
import re

SITE = 'https://www.prestigeenterprises.in'
BRAND = 'Prestige Projects'

PHONE_DISPLAY = '+91 96895 57788'
PHONE_TEL = '+919689557788'
WA = 'https://wa.me/919689557788'
EMAIL = 'prestigeprojects1956@gmail.com'

STREET = 'Prestige One, Godrej Hill, Khadakpada'
LOCALITY = 'Kalyan'
REGION = 'Maharashtra'
POSTAL = '421301'
COUNTRY = 'IN'
ADDRESS_LINE = f'{STREET}, {LOCALITY}, {REGION} {POSTAL}'
MAPS_URL = 'https://www.google.com/maps/place/PRESTIGE+ONE/@19.262936,73.1425496,17z/data=!3m1!4b1!4m6!3m5!1s0x3be7968ee12f5ffd:0x3b8bf633a3480b65!8m2!3d19.262936!4d73.1425496!16s%2Fg%2F11yjshmnqv'
MAPS_EMBED = 'https://www.google.com/maps?q=19.262936,73.1425496&z=17&output=embed'

# Fill these in when you have them. Empty = not shown anywhere on the site.
RERA_NO = 'P51700052362'
META_PIXEL_ID = ''      # Meta (Facebook) Pixel ID for YOUR ad account. The old client's pixel was removed.
GTM_ID = 'GTM-KH9KRC8Z'  # Google tag / Tag Manager container
GA_ADS_ID = 'AW-18591260232'  # Google Ads AW id
SAME_AS = []            # profile URLs, e.g. your Facebook Page and Instagram


def gtm_head():
    """Google tag — deferred GTM + Google Ads AW tag. Place immediately after <head> on every page."""
    parts = []
    if GA_ADS_ID:
        parts.append(
            '<!-- Google tag (gtag.js) -->\n'
            f'<script async src="https://www.googletagmanager.com/gtag/js?id={GA_ADS_ID}"></script>\n'
            '<script>\n'
            '  window.dataLayer = window.dataLayer || [];\n'
            '  function gtag(){dataLayer.push(arguments);}\n'
            "  gtag('js', new Date());\n"
            f"  gtag('config', '{GA_ADS_ID}');\n"
            '</script>\n'
            '<script>\n'
            'function gtag_report_conversion(url) {\n'
            '  if (window.__peWaConv) return false;\n'
            '  window.__peWaConv = 1;\n'
            '  var sent = false;\n'
            '  function go() {\n'
            '    if (sent) return;\n'
            '    sent = true;\n'
            "    if (typeof(url) != 'undefined') { window.location = url; }\n"
            '  }\n'
            '  try {\n'
            "    gtag('event', 'conversion', {\n"
            "        'send_to': 'AW-18591260232/8aqkCMzHxsMdEMi8gKFF',\n"
            "        'event_callback': go\n"
            '    });\n'
            '  } catch (e) { go(); }\n'
            '  setTimeout(go, 1000);\n'
            '  return false;\n'
            '}\n'
            '</script>\n'
        )
    if GTM_ID:
        parts.append(
            '<script>\n'
            'window.dataLayer=window.dataLayer||[];\n'
            'function gtag(){dataLayer.push(arguments);}\n'
            "gtag('js',new Date());\n"
            '(function(){\n'
            f"var id='{GTM_ID}';\n"
            'function load(){if(window.__peGtm)return;window.__peGtm=1;'
            "var s=document.createElement('script');s.async=true;"
            "s.src='https://www.googletagmanager.com/gtm.js?id='+id;"
            'document.head.appendChild(s);}\n'
            "if('requestIdleCallback' in window)requestIdleCallback(load,{timeout:3500});\n"
            'else window.addEventListener("load",function(){setTimeout(load,1200);});\n'
            '})();\n'
            '</script>\n'
        )
    return ''.join(parts)


def tag_whatsapp_clicks(html):
    """Add the Ads WhatsApp conversion handler to every wa.me link. Existing hrefs stay unchanged."""
    def repl(m):
        tag = m.group(0)
        if 'wa.me' not in tag and 'api.whatsapp.com' not in tag:
            return tag
        if 'gtag_report_conversion' in tag:
            return tag
        return tag[:-1] + ' onclick="return gtag_report_conversion(this.href)">'
    return re.sub(r'<a\b[^>]*>', repl, html)

BUILD_DATE = '2026-10-29'
LANGS = ['en', 'hi', 'mr']
LOCALE = {'en': 'en_IN', 'hi': 'hi_IN', 'mr': 'mr_IN'}
HTML_LANG = {'en': 'en-IN', 'hi': 'hi-IN', 'mr': 'mr-IN'}
LANG_NAME = {'en': 'English', 'hi': 'हिन्दी', 'mr': 'मराठी'}
LANG_SHORT = {'en': 'EN', 'hi': 'हिं', 'mr': 'मरा'}
