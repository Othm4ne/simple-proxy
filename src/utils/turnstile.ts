import { H3Event, EventHandlerRequest } from 'h3';
import { SignJWT, jwtVerify } from 'jose';
import { getIp } from '@/utils/ip';

// Environment configuration for Cloudflare Turnstile integration
const turnstileSecret = process.env.TURNSTILE_SECRET ?? null;
const jwtSecret = process.env.JWT_SECRET ?? null;

const tokenHeader = 'X-Token';
const jwtPrefix = 'jwt|';
const turnstilePrefix = 'turnstile|';

/**
 * Checks if Turnstile authentication is enabled.
 * Requires both TURNSTILE_SECRET and JWT_SECRET environment variables.
 * @returns true if both secrets are configured
 */
export function isTurnstileEnabled() {
  return !!turnstileSecret && !!jwtSecret;
}

/**
 * Creates a JWT token for authenticated users.
 * The token includes the user's IP address and expires in 10 minutes.
 * @param ip - User's IP address
 * @returns JWT token string
 */
export async function makeToken(ip: string) {
  if (!jwtSecret) throw new Error('Cannot make token without a secret');
  return await new SignJWT({ ip })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('10m')
    .sign(new TextEncoder().encode(jwtSecret));
}

/**
 * Sets the authentication token in the response header.
 * Used to return JWT tokens to clients after Turnstile validation.
 * @param event - H3 event object
 * @param token - JWT token to set
 */
export function setTokenHeader(
  event: H3Event<EventHandlerRequest>,
  token: string,
) {
  setHeader(event, tokenHeader, token);
}

/**
 * Creates a new JWT token if the request has a valid Turnstile token.
 * Converts turnstile tokens (one-time use) to JWT tokens (reusable for 10 minutes).
 * @param event - H3 event object
 * @returns JWT token string or null if not applicable
 */
export async function createTokenIfNeeded(
  event: H3Event<EventHandlerRequest>,
): Promise<null | string> {
  if (!isTurnstileEnabled()) return null;
  if (!jwtSecret) return null;
  const token = event.headers.get(tokenHeader);
  if (!token) return null;
  if (!token.startsWith(turnstilePrefix)) return null;

  return await makeToken(getIp(event));
}

/**
 * Validates if a request is allowed based on authentication.
 * Supports two token types:
 * - JWT tokens (jwt|...) - Validated locally, IP-bound, expires in 10 minutes
 * - Turnstile tokens (turnstile|...) - Validated with Cloudflare, one-time use
 *
 * @param event - H3 event object
 * @returns true if request is authorized, false otherwise
 */
export async function isAllowedToMakeRequest(
  event: H3Event<EventHandlerRequest>,
) {
  // If Turnstile is not enabled, allow all requests
  if (!isTurnstileEnabled()) return true;

  const token = event.headers.get(tokenHeader);
  if (!token) return false;
  if (!jwtSecret || !turnstileSecret) return false;

  // Handle JWT tokens - validate signature and IP match
  if (token.startsWith(jwtPrefix)) {
    const jwtToken = token.slice(jwtPrefix.length);
    let jwtPayload: { ip: string } | null = null;
    try {
      const jwtResult = await jwtVerify<{ ip: string }>(
        jwtToken,
        new TextEncoder().encode(jwtSecret),
        {
          algorithms: ['HS256'],
        },
      );
      jwtPayload = jwtResult.payload;
    } catch {}
    if (!jwtPayload) return false;
    if (getIp(event) !== jwtPayload.ip) return false;
    return true;
  }

  // Handle Turnstile tokens - validate with Cloudflare API
  if (token.startsWith(turnstilePrefix)) {
    const turnstileToken = token.slice(turnstilePrefix.length);
    const formData = new FormData();
    formData.append('secret', turnstileSecret);
    formData.append('response', turnstileToken);
    formData.append('remoteip', getIp(event));

    const result = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        body: formData,
        method: 'POST',
      },
    );

    const outcome: { success: boolean } = await result.json();
    return outcome.success;
  }

  return false;
}
