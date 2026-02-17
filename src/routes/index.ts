import { getBodyBuffer } from '@/utils/body';
import {
  getProxyHeaders,
  getAfterResponseHeaders,
  getBlacklistedHeaders,
} from '@/utils/headers';
import {
  createTokenIfNeeded,
  isAllowedToMakeRequest,
  setTokenHeader,
} from '@/utils/turnstile';

/**
 * Main proxy request handler.
 * This handler processes incoming HTTP requests and forwards them to the destination URL,
 * bypassing CORS restrictions and handling header transformations.
 *
 * Flow:
 * 1. Handle CORS preflight requests
 * 2. Parse and validate destination URL
 * 3. Verify authentication (if Turnstile is enabled)
 * 4. Process request headers and body
 * 5. Forward request to destination
 * 6. Transform and return response with CORS headers
 */
export default defineEventHandler(async (event) => {
  // Handle CORS preflight requests (OPTIONS method)
  if (isPreflightRequest(event)) return handleCors(event, {});

  // Parse destination URL from query parameter
  // If no destination is provided, return a health check response
  const destination = getQuery<{ destination?: string }>(event).destination;
  if (!destination)
    return await sendJson({
      event,
      status: 200,
      data: {
        message: `Proxy is working as expected (v${
          useRuntimeConfig(event).version
        })`,
      },
    });

  // Verify authentication if Turnstile is enabled
  // Returns 401 if token validation fails
  if (!(await isAllowedToMakeRequest(event)))
    return await sendJson({
      event,
      status: 401,
      data: {
        error: 'Invalid or missing token',
      },
    });

  // Read request body for POST, PUT, PATCH, DELETE methods
  const body = await getBodyBuffer(event);
  // Create JWT token from validated Turnstile token (if applicable)
  const token = await createTokenIfNeeded(event);

  // Forward the request to the destination URL
  try {
    await specificProxyRequest(event, destination, {
      blacklistedHeaders: getBlacklistedHeaders(),
      fetchOptions: {
        redirect: 'follow',
        headers: getProxyHeaders(event.headers),
        body,
      },
      onResponse(outputEvent, response) {
        const headers = getAfterResponseHeaders(response.headers, response.url);
        setResponseHeaders(outputEvent, headers);
        if (token) setTokenHeader(event, token);
      },
    });
  } catch (e) {
    console.log('Error fetching', e);
    throw e;
  }
});
