# simple-proxy

Simple reverse proxy to bypass CORS, used by [movie-web](https://movie-web.app).
Read the docs at https://docs.movie-web.app/proxy/introduction

---

## What does this do?

**simple-proxy** is a lightweight reverse proxy server that acts as an intermediary between web browsers and destination servers. Its primary purpose is to bypass Cross-Origin Resource Sharing (CORS) restrictions that browsers enforce for security.

### Key Capabilities:

1. **CORS Bypass**: Allows web applications to make requests to any domain without being blocked by browser CORS policies
2. **Header Transformation**: Enables setting protected HTTP headers (like Cookie, Referer, Origin) through X-prefixed alternatives
3. **Multi-Platform**: Deployable on serverless platforms thanks to Nitro framework
4. **Optional Bot Protection**: Integrates with Cloudflare Turnstile to prevent abuse

---

## How It Works

```
Browser ──[request with ?destination=URL]──▶ Proxy ──[forwarded request]──▶ Target Server
                                              │                                    │
Browser ◀──[response with CORS headers]───────┘                                    │
                                                                                   │
Proxy ◀──────────────[response]────────────────────────────────────────────────────┘
```

### Request Flow:

1. **Client sends request** to proxy with destination URL as query parameter:
   ```
   GET https://your-proxy.com/?destination=https://api.example.com/data
   ```

2. **Proxy processes request**:
   - Validates authentication (if Turnstile enabled)
   - Transforms headers (X-Cookie → Cookie, X-Referer → Referer, etc.)
   - Removes platform-specific headers
   - Forwards request to destination

3. **Proxy returns response**:
   - Adds CORS headers (`Access-Control-Allow-Origin: *`)
   - Transforms response headers (Set-Cookie → X-Set-Cookie)
   - Returns data to client

### Header Transformation

Protected headers that browsers don't allow setting can be sent via X-prefixed alternatives:

| Client Header | Forwarded As |
|--------------|--------------|
| `X-Cookie` | `Cookie` |
| `X-Referer` | `Referer` |
| `X-Origin` | `Origin` |
| `X-User-Agent` | `User-Agent` |

Response headers are also transformed:
- `Set-Cookie` → `X-Set-Cookie` (since browsers block reading Set-Cookie via JS)
- `X-Final-Destination` header shows the final URL after redirects

---

### features:
 - Deployable on many platforms - thanks to nitro
 - header rewrites - read and write protected headers
 - bypass CORS - always allows browser to send requests through it
 - secure it with turnstile - prevent bots from using your proxy

> [!WARNING]
> Turnstile integration only works properly with cloudflare workers as platform

### supported platforms:
 - cloudflare workers
 - AWS lambda
 - nodejs
 - netlify edge functions

---

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TURNSTILE_SECRET` | No | Cloudflare Turnstile secret key for bot protection |
| `JWT_SECRET` | No | Secret for signing JWT tokens (required if Turnstile enabled) |
| `REQ_DEBUG` | No | Set to `'true'` to enable request logging |

### Authentication Flow (with Turnstile)

When `TURNSTILE_SECRET` and `JWT_SECRET` are configured:

1. **First Request**: Client includes `X-Token: turnstile|<turnstile-token>`
   - Proxy validates with Cloudflare Turnstile API
   - If valid, returns `X-Token: jwt|<jwt-token>` in response
   
2. **Subsequent Requests**: Client includes `X-Token: jwt|<jwt-token>`
   - Proxy validates JWT locally (faster)
   - JWT is IP-bound and expires in 10 minutes
   - No need to solve Turnstile again

---

## Usage Examples

### Basic Request
```javascript
fetch('https://your-proxy.com/?destination=' + encodeURIComponent('https://api.example.com/data'))
  .then(res => res.json())
  .then(data => console.log(data));
```

### With Protected Headers
```javascript
fetch('https://your-proxy.com/?destination=' + encodeURIComponent('https://api.example.com/data'), {
  headers: {
    'X-Cookie': 'session=abc123',
    'X-Referer': 'https://example.com'
  }
})
.then(res => res.json());
```

### Health Check
```javascript
// Request without destination parameter returns health status
fetch('https://your-proxy.com/')
  .then(res => res.json())
  .then(data => console.log(data.message)); // "Proxy is working as expected (v2.1.4)"
```

---

## Development

```bash
# Install dependencies
pnpm install

# Run development server
pnpm dev

# Build for production
pnpm build                    # Auto-detect platform
pnpm build:cloudflare         # Cloudflare Workers
pnpm build:aws                # AWS Lambda
pnpm build:node               # Node.js server
pnpm build:netlify            # Netlify Edge Functions

# Lint code
pnpm lint
```

---

## Deployment

See the [official documentation](https://docs.movie-web.app/proxy/introduction) for detailed deployment guides for each platform.
