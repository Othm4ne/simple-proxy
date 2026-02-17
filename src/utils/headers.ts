const headerMap: Record<string, string> = {
  'X-Cookie': 'Cookie',
  'X-Referer': 'Referer',
  'X-Origin': 'Origin',
  'X-User-Agent': 'User-Agent',
  'X-X-Real-Ip': 'X-Real-Ip',
};

// Headers that should be removed from the proxied request
// This includes platform-specific headers and those mapped above
const blacklistedHeaders = [
  'cf-connecting-ip',
  'cf-worker',
  'cf-ray',
  'cf-visitor',
  'cf-ew-via',
  'cdn-loop',
  'x-amzn-trace-id',
  'cf-ipcountry',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'forwarded',
  'x-real-ip',
  'content-length',
  ...Object.keys(headerMap),
];

/**
 * Copies a header from input to output with key transformation.
 * Used to map X-prefixed headers to their actual HTTP header names.
 * @param headers - Source headers object
 * @param outputHeaders - Destination headers object
 * @param inputKey - Key to read from source (e.g., 'X-Cookie')
 * @param outputKey - Key to write to destination (e.g., 'Cookie')
 */
function copyHeader(
  headers: Headers,
  outputHeaders: Headers,
  inputKey: string,
  outputKey: string,
) {
  if (headers.has(inputKey))
    outputHeaders.set(outputKey, headers.get(inputKey) ?? '');
}

/**
 * Transforms incoming request headers for the proxied request.
 * Maps X-prefixed headers (like X-Cookie) to actual headers (Cookie).
 * Sets a default User-Agent if none provided.
 * @param headers - Original request headers
 * @returns Transformed headers to send to the destination
 */
export function getProxyHeaders(headers: Headers): Headers {
  const output = new Headers();

  // default user agent
  output.set(
    'User-Agent',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0',
  );

  Object.entries(headerMap).forEach((entry) => {
    copyHeader(headers, output, entry[0], entry[1]);
  });

  return output;
}

/**
 * Prepares response headers for the client.
 * Adds CORS headers to allow browser access and exposes custom headers.
 * Transforms Set-Cookie to X-Set-Cookie since Set-Cookie cannot be read by JS.
 * @param headers - Response headers from destination server
 * @param finalUrl - Final URL after redirects
 * @returns Headers to send back to client
 */
export function getAfterResponseHeaders(
  headers: Headers,
  finalUrl: string,
): Record<string, string> {
  const output: Record<string, string> = {};

  if (headers.has('Set-Cookie'))
    output['X-Set-Cookie'] = headers.get('Set-Cookie') ?? '';

  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': '*',
    Vary: 'Origin',
    'X-Final-Destination': finalUrl,
  };
}

/**
 * Returns the list of headers that should be removed from proxied requests.
 * These are platform-specific headers that shouldn't be forwarded.
 * @returns Array of header names to blacklist
 */
export function getBlacklistedHeaders() {
  return blacklistedHeaders;
}
