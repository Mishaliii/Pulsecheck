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
  const namedPath = params.get('path');
  if (namedPath) return normalizeApiPath(namedPath);

  const captures = [...params.entries()]
    .filter(([key]) => /^\d+$/.test(key))
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([, value]) => value);

  return captures.length ? normalizeApiPath(captures.join('/')) : null;
}

function normalizeRequestUrl(request) {
  const parsedUrl = new URL(request.url || '/', 'http://vercel.local');
  const invokePath = getHeader(request, 'x-invoke-path');
  const matchedPath = getHeader(request, 'x-matched-path');
  const routeMatchesPath = getRouteMatchesPath(request);
  const originalUrl = request.originalUrl;
  const queryPath = request.query?.path ?? parsedUrl.searchParams.get('path');

  let pathname = null;
  let candidateQuery = null;
  for (const candidate of [invokePath, matchedPath, routeMatchesPath, originalUrl, queryPath, parsedUrl.pathname]) {
    if (candidate == null) continue;

    if (Array.isArray(candidate)) {
      pathname = normalizeApiPath(candidate.join('/'));
    } else {
      const decodedCandidate = decodeValue(candidate).replace(/^https?:\/\/[^/]+/i, '');
      const queryIndex = decodedCandidate.indexOf('?');
      if (queryIndex >= 0) candidateQuery = decodedCandidate.slice(queryIndex + 1);
      pathname = normalizeApiPath(decodedCandidate);
    }

    if (pathname) break;
  }

  if (!pathname) pathname = '/api';

  const ignoredParams = new Set(['path', '__shape']);
  const searchParams = new URLSearchParams(candidateQuery || '');
  parsedUrl.searchParams.forEach((value, key) => {
    if (!ignoredParams.has(key)) searchParams.set(key, value);
  });
  const query = searchParams.toString();
  request.url = query ? `${pathname}?${query}` : pathname;
  return request.url;
}

module.exports = { normalizeRequestUrl };