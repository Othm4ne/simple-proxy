import {
  H3Event,
  Duplex,
  ProxyOptions,
  getProxyRequestHeaders,
  RequestHeaders,
} from 'h3';

// HTTP methods that typically include a request body
const PayloadMethods = new Set(['PATCH', 'POST', 'PUT', 'DELETE']);

/**
 * Additional options for the proxy request beyond standard ProxyOptions
 */
export interface ExtraProxyOptions {
  blacklistedHeaders?: string[];
}

/**
 * Merges multiple header objects into a single Headers instance.
 * Later inputs override earlier ones for duplicate keys.
 * @param defaults - Default headers to start with
 * @param inputs - Additional header objects to merge
 * @returns Merged Headers object
 */
function mergeHeaders(
  defaults: HeadersInit,
  ...inputs: (HeadersInit | RequestHeaders | undefined)[]
) {
  const _inputs = inputs.filter(Boolean) as HeadersInit[];
  if (_inputs.length === 0) {
    return defaults;
  }
  const merged = new Headers(defaults);
  for (const input of _inputs) {
    if (input.entries) {
      for (const [key, value] of (input.entries as any)()) {
        if (value !== undefined) {
          merged.set(key, value);
        }
      }
    } else {
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
          merged.set(key, value);
        }
      }
    }
  }
  return merged;
}

/**
 * Proxies an HTTP request to a target URL with custom header handling.
 * This is the core proxy function that:
 * - Handles request body for appropriate HTTP methods
 * - Removes blacklisted headers (platform-specific headers)
 * - Merges custom headers with request headers
 * - Forwards the request to the target URL
 *
 * @param event - H3 event object representing the incoming request
 * @param target - Destination URL to proxy the request to
 * @param opts - Proxy options including blacklisted headers and fetch options
 * @returns Response from sendProxy
 */
export async function specificProxyRequest(
  event: H3Event,
  target: string,
  opts: ProxyOptions & ExtraProxyOptions = {},
) {
  let body;
  let duplex: Duplex | undefined;
  // Only read body for methods that typically have one
  if (PayloadMethods.has(event.method)) {
    if (opts.streamRequest) {
      body = getRequestWebStream(event);
      duplex = 'half';
    } else {
      body = await readRawBody(event, false).catch(() => undefined);
    }
  }

  const method = opts.fetchOptions?.method || event.method;
  const oldHeaders = getProxyRequestHeaders(event);
  // Remove blacklisted headers to avoid leaking platform-specific information
  opts.blacklistedHeaders?.forEach((header) => {
    const keys = Object.keys(oldHeaders).filter(
      (v) => v.toLowerCase() === header.toLowerCase(),
    );
    keys.forEach((k) => delete oldHeaders[k]);
  });

  const fetchHeaders = mergeHeaders(
    oldHeaders,
    opts.fetchOptions?.headers,
    opts.headers,
  );
  const headerObj = Object.fromEntries([...(fetchHeaders.entries as any)()]);
  // Debug logging if enabled via environment variable
  if (process.env.REQ_DEBUG === 'true') {
    console.log({
      type: 'request',
      method,
      url: target,
      headers: headerObj,
    });
  }

  return sendProxy(event, target, {
    ...opts,
    fetchOptions: {
      method,
      body,
      duplex,
      ...opts.fetchOptions,
      headers: fetchHeaders,
    },
  });
}
