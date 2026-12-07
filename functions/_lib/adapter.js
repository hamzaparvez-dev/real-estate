/**
 * Adapt existing Node-style (req, res) handlers to Cloudflare Pages Functions.
 */
export async function runNodeHandler(handler, request, env) {
  for (const [key, value] of Object.entries(env || {})) {
    if (typeof value === 'string') process.env[key] = value;
  }

  const url = new URL(request.url);
  const headerObj = {};
  request.headers.forEach((value, key) => {
    headerObj[key.toLowerCase()] = value;
  });

  // Cloudflare geo / client IP → shapes the old Vercel handlers expect.
  if (!headerObj['x-forwarded-for'] && headerObj['cf-connecting-ip']) {
    headerObj['x-forwarded-for'] = headerObj['cf-connecting-ip'];
  }
  if (!headerObj['x-forwarded-proto']) {
    headerObj['x-forwarded-proto'] = url.protocol.replace(':', '');
  }
  if (!headerObj['x-forwarded-host']) {
    headerObj['x-forwarded-host'] = headerObj.host || url.host;
  }
  if (!headerObj['x-vercel-ip-city'] && headerObj['cf-ipcity']) {
    headerObj['x-vercel-ip-city'] = headerObj['cf-ipcity'];
  }
  if (!headerObj['x-vercel-ip-country'] && headerObj['cf-ipcountry']) {
    headerObj['x-vercel-ip-country'] = headerObj['cf-ipcountry'];
  }
  if (!headerObj['x-vercel-ip-country-region'] && headerObj['cf-region']) {
    headerObj['x-vercel-ip-country-region'] = headerObj['cf-region'];
  }

  let body = null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = Buffer.from(await request.arrayBuffer());
  }

  const req = {
    method: request.method,
    headers: headerObj,
    url: url.pathname + url.search,
    body,
    query: Object.fromEntries(url.searchParams),
    socket: { remoteAddress: headerObj['cf-connecting-ip'] || '' },
  };

  let statusCode = 200;
  const resHeaders = new Headers();
  const chunks = [];
  let finished;

  const done = new Promise((resolve) => {
    finished = resolve;
  });

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(value) {
      statusCode = value;
    },
    setHeader(name, value) {
      if (name.toLowerCase() === 'set-cookie') {
        resHeaders.append(name, String(value));
      } else {
        resHeaders.set(name, String(value));
      }
    },
    end(chunk) {
      if (chunk != null) {
        chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      }
      finished(new Response(chunks.join(''), { status: statusCode, headers: resHeaders }));
    },
  };

  await handler(req, res);
  return done;
}
