function getPathSegments(value) {
  const values = Array.isArray(value) ? value : [value];
  return values
    .flatMap((segment) => String(segment).split('/'))
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment));
}

function normalizeRequestUrl(request) {
  const parsedUrl = new URL(request.url || '/', 'http://vercel.local');
  let pathname = parsedUrl.pathname;
  const catchAllBasePaths = new Set(['/', '/api', '/api/', '/[...path]', '/api/[...path]']);
  const requestPath = request.query?.path;
  const urlPath = parsedUrl.searchParams.get('path');
  const catchAllPath = requestPath ?? (catchAllBasePaths.has(pathname) ? urlPath : null);

  if (catchAllPath != null && catchAllBasePaths.has(pathname)) {
    const segments = getPathSegments(catchAllPath);
    pathname = segments.length ? `/api/${segments.join('/')}` : '/api';
    parsedUrl.searchParams.delete('path');
  } else if (!pathname.startsWith('/api/')) {
    pathname = pathname === '/' ? '/api' : `/api${pathname}`;
  }

  const query = parsedUrl.searchParams.toString();
  request.url = query ? `${pathname}?${query}` : pathname;
  return request.url;
}

module.exports = { normalizeRequestUrl };