let currentAuthToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

const PUBLIC_API_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/setup',
  '/api/auth/status',
  '/api/health',
]);

export function setApiAuthToken(token: string | null) {
  currentAuthToken = token;
}

export function setApiUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/**
 * Fetch wrapper that attaches the in-memory staff session Bearer token
 * to same-origin protected `/api/*` requests without monkey-patching `window.fetch`.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;

  let sameOriginApiPath: string | null = null;
  try {
    const resolved = new URL(rawUrl, window.location.origin);
    if (
      resolved.origin === window.location.origin &&
      resolved.pathname.startsWith('/api/')
    ) {
      sameOriginApiPath = resolved.pathname;
    }
  } catch {
    sameOriginApiPath = null;
  }

  const requestToken = currentAuthToken;
  let finalInit = init;
  if (requestToken && sameOriginApiPath && !PUBLIC_API_PATHS.has(sameOriginApiPath)) {
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined)
    );
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${requestToken}`);
    }
    finalInit = { ...(init || {}), headers };
  }

  const response = await globalThis.fetch(input, finalInit);

  if (
    response.status === 401 &&
    sameOriginApiPath &&
    !PUBLIC_API_PATHS.has(sameOriginApiPath) &&
    sameOriginApiPath !== '/api/auth/logout' &&
    requestToken &&
    currentAuthToken === requestToken
  ) {
    currentAuthToken = null;
    unauthorizedHandler?.();
  }

  return response;
}
