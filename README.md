# @glagfx/site-signal

First-party, server-side visit and conversion tracking for Next.js (App Router) sites.

The browser only ever talks to the site's own `/api/gfx/e` route. That route checks the
request, works out the visitor id, strips anything personal, and forwards the event
server-to-server to the collector (contract v1). No third-party script, no third-party cookie.

- **With analytics consent:** two first-party cookies, `gfx_vid` (13 months) and `gfx_sid`
  (30 minutes idle), both `HttpOnly; Secure; SameSite=Lax; Path=/`.
- **Without consent:** no cookies at all. The visitor is counted with `cl_` + HMAC(daily salt,
  IP + user agent + host), computed on the server and never sent to the browser. The salt
  changes every UTC day, so visits can't be linked across days. Raw IPs are never forwarded.
- **Ad click ids** (`gclid`, `gbraid`, `wbraid`, `fbclid`, `msclkid`) are only forwarded with
  marketing consent. `Sec-GPC: 1` always forces marketing off.
- **Query strings** are reduced to `utm_*` (plus click ids when allowed); referrers to origin + path.
- **Forms:** only the form's `id` or `name` is sent, never field values. Add `data-gfx-ignore`
  to a form (or any ancestor) to skip it.
- **Never breaks the page:** the route always answers without a body (204 normally), times out
  after 2 seconds, and is a silent no-op (one console warning) when `GFX_SITE_KEY` is unset.
- Basic bot filter (empty user agent, or one containing bot / crawler / spider / headless).

Peer dependencies: `next >= 15`, `react >= 19`. No runtime dependencies.

## Install in 5 steps

1. **Add the dependency** (pinned git tag, no registry token needed):

   ```bash
   pnpm add github:GlaGFX/site-signal#v1.0.0
   ```

2. **Set both environment variables** on the hosting project (server-only, never `NEXT_PUBLIC_`):

   | Variable | Required | What it is |
   | --- | --- | --- |
   | `GFX_SITE_KEY` | yes | The site's ingest key (`gfxs_...`). Unset = tracking off. |
   | `GFX_SIGNAL_SALT` | yes | Random secret, at least 32 characters, for cookieless ids (`openssl rand -base64 32`). Separate from the site key, which is never used for this. If unset, each server instance makes its own random secret and cookieless counts get split across instances. |
   | `GFX_SIGNAL_ENDPOINT` | no | Override the collector URL (e.g. a staging collector). |

3. **Add the collector route** at `app/api/gfx/e/route.ts`:

   ```ts
   import { createCollectorRoute } from "@glagfx/site-signal";

   // consentCookie: the cookie your consent banner writes ("analytics", "analytics,marketing",
   // "all", "none", or JSON {"analytics":true,"marketing":false}). No banner = cookieless only.
   export const { POST } = createCollectorRoute({ consentCookie: "gfx_consent" });
   ```

   Need different consent logic? Pass `readConsent: (request) => ({ analytics, marketing })`.

4. **Render the component once** in the root layout:

   ```tsx
   import { GfxSignal } from "@glagfx/site-signal/client";

   <body>
     {children}
     <GfxSignal telClickConversion="call_click" />
   </body>
   ```

   It sends a pageview on load and on every client-side navigation, a `form` event on submit,
   and (optionally) a conversion when a `tel:` link is clicked.

5. **Record conversions** where they really happen:

   ```ts
   // client code, after the server confirmed success
   import { gfxConversion } from "@glagfx/site-signal/client";
   gfxConversion("lead");
   gfxConversion("booking", 250000); // value in pence

   // or from anywhere on the page
   window.gfxSignal?.conversion("lead");

   // server code (webhooks, server actions): never throws
   import { trackServerConversion } from "@glagfx/site-signal";
   import { cookies } from "next/headers";
   await trackServerConversion({
     name: "purchase",
     valuePence: 4500,
     path: "/checkout",
     eventId: stripeEvent.id, // idempotency key
     cookies: await cookies(), // or visitorId from your own metadata
   });
   ```

   If the site has a Content-Security-Policy, `connect-src 'self'` is enough.

## API

### `createCollectorRoute(options?) => { POST }`

| Option | Default |
| --- | --- |
| `siteKey` | `process.env.GFX_SITE_KEY` |
| `endpoint` | `process.env.GFX_SIGNAL_ENDPOINT`, then `https://app.glasgowgfx.com/api/integrations/sites/events` |
| `hmacSecret` | `process.env.GFX_SIGNAL_SALT` (>= 32 chars); never the site key. Unset = random per-process secret, with one warning |
| `consentCookie` | `"gfx_consent"` |
| `readConsent(request)` | reads `consentCookie` |
| `allowedHosts` | `[]` (the request's own host is always allowed) |
| `maxBodyBytes` / `maxEvents` / `timeoutMs` | 16 KB / 20 / 2000 ms |

Responses: `204` (accepted, dropped or forwarded; never a 500), `403` cross-origin, `413` body
too large, `400` not a batch.

### `<GfxSignal endpoint? trackForms? telClickConversion? />`

### `gfxConversion(name, valuePence?)`

### `trackServerConversion({ name, valuePence?, currency?, path, visitorId?, sessionId?, eventId?, cookies?, occurredAt? })`

Resolves `{ ok, status? }`; never throws. Consent is recorded as granted only when a real
`gfx_vid` (or an explicit `visitorId`) is present, since that cookie only exists after consent.

## Event contract v1 (what reaches the collector)

```text
POST <endpoint>
Authorization: Bearer <GFX_SITE_KEY>
{ "events": [ {
  event_id, visitor_id, session_id, consent: "granted" | "denied",
  type: "pageview" | "form" | "conversion", path, url?, referrer?,
  utm?: { source?, medium?, campaign?, term?, content? },
  click_ids?: { gclid?, gbraid?, wbraid?, fbclid?, msclkid? },
  form_id?, conversion?: { name, value_pence?, currency?: "GBP" },
  occurred_at
} ] }
```

No names, emails, phone numbers or form values, ever.

## Development

```bash
pnpm install
pnpm test        # vitest
pnpm typecheck
pnpm build       # writes dist/ — commit it: git installs don't run a build
```

Release: bump `version`, `pnpm build`, commit `dist/`, tag `vX.Y.Z`, push the tag, then update the
pinned tag in each site.
