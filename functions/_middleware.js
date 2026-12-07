import redirects from './_lib/redirects.json';

const SKIP_EXT = /\.[a-z0-9]{1,8}$/i;
const SKIP_PREFIXES = ['/api/', '/cdn-cgi/'];

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const { pathname } = url;

  const mapped = redirects[pathname];
  if (mapped) {
    const [dest, status] = mapped;
    return Response.redirect(new URL(dest, url.origin).toString(), status);
  }

  // Ads landing must remain extensionless 200 (handled by functions/go/whatsapp.js).
  if (pathname === '/go/whatsapp') {
    return context.next();
  }

  const skip =
    (context.request.method !== 'GET' && context.request.method !== 'HEAD') ||
    SKIP_PREFIXES.some((p) => pathname.startsWith(p)) ||
    SKIP_EXT.test(pathname) ||
    pathname.endsWith('/') ||
    pathname === '/';

  if (!skip) {
    url.pathname = pathname + '/';
    return Response.redirect(url.toString(), 308);
  }

  return context.next();
}
