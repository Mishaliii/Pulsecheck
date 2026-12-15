function decodeValue(value) {
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
}

function normalizeApiPath(value) {
  if (!value) return null;

  let pathname = decodeValue(value).split(/[?#]/, 1)[0].trim();
  if (!pathname) return null;

  pathname = pathname.replace(/^https?:\/\/[^/]+/i, '');
  if (pathname.startsWith('/api/')) return pathname;
  if (pathname === '/api') return pathname;

  if (pathname.startsWith('/')) pathname = pathname.slice(1);
  if (!pathname || pathname === 'api' || pathname.startsWith('api/index')) return null;
  if (pathname.startsWith('api/')) return `/${pathname}`;

  return `/api/${pathname}`;
}

function getHeader(request, name) {
  return request.headers?.[name] ?? request.headers?.[name.toLowerCase()] ?? null;
}

function getRouteMatchesPath(request) {
  const routeMatches = getHeader(request, 'x-now-route-matches');
  if (!routeMatches) return null;

  const params = new URLSearchParams(routeMatches);
  const captures = [...params.entries()]
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, value]) => value);

  return captures.length ? normalizeApiPath(captures.join('/')) : null;
}

function normalizeRequestUrl(request) {
  const parsedUrl = new URL(request.url || '/', 'http://vercel.local');
  const headers = request.headers || {};
  const matchedPath = getHeader(request, 'x-matched-path');
  const routeMatchesPath = getRouteMatchesPath(request);
  const queryPath = request.query?.path ?? parsedUrl.searchParams.get('path');

  let pathname = null;
  for (const candidate of [matchedPath, routeMatchesPath, queryPath, parsedUrl.pathname]) {
    if (candidate == null) continue;

    if (Array.isArray(candidate)) {
      pathname = normalizeApiPath(candidate.join('/'));
    } else {
      pathname = normalizeApiPath(candidate);
    }

    if (pathname) break;
  }

  if (!pathname) pathname = '/api';

  const ignoredParams = new Set(['path', '__shape']);
  parsedUrl.searchParams.forEach((value, key) => {
    if (ignoredParams.has(key)) parsedUrl.searchParams.delete(key);
  });
  const query = parsedUrl.searchParams.toString();
  request.url = query ? `${pathname}?${query}` : pathname;
  return request.url;
}

module.exports = { normalizeRequestUrl };