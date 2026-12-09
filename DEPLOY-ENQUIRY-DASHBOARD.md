# Private enquiry CRM deployment

The private dashboard is at `/login/`. Enquiries and follow-up metadata are stored in **Cloudflare KV** (`PRESTIGE_KV`) by Cloudflare Pages Functions (`functions/api/*`).

## Required Cloudflare Pages secrets

Add these under **Cloudflare → Workers & Pages → prestige-enterprises → Settings → Variables and Secrets** (Production), or with Wrangler:

```bash
npx wrangler pages secret put ADMIN_PASSWORD --project-name=prestige-enterprises
# or a scrypt hash instead:
# npx wrangler pages secret put ADMIN_PASSWORD_HASH --project-name=prestige-enterprises
npx wrangler pages secret put AUTH_SECRET --project-name=prestige-enterprises
```

- `ADMIN_PASSWORD` — plain dashboard password (or `ADMIN_PASSWORD_HASH` scrypt hash).
- `AUTH_SECRET` — random session-signing secret (at least 32 characters).

KV binding `PRESTIGE_KV` is configured in `wrangler.toml` (namespace `PRESTIGE_CRM`). No Upstash Redis credentials are required.

Never commit secrets to GitHub. Redeploy Pages after adding secrets.

## CRM features

- Search by name, mobile, configuration, purpose, message or source.
- Filter by lead status and marketing consent.
- Track New, Contacted, Qualified and Closed leads.
- Save internal follow-up notes and use Call / WhatsApp actions.
- Export only contacts who explicitly opted into future marketing.
- An 8-hour signed, HttpOnly, SameSite=Strict admin session.
- Up to 5,000 retained enquiries.

## Contact and cookie privacy

Contact details are collected only when a visitor voluntarily submits the enquiry form. Submitting requests contact about that specific enquiry. A separate optional, unchecked box records permission for future property updates and offers. The marketing CSV export includes only contacts with that recorded opt-in.

Cookies are not used to infer names, phone numbers or email addresses. The dashboard uses a strictly necessary session cookie only after administrator sign-in. Do not add advertising or analytics trackers without separate disclosure and appropriate consent.

## First production test

1. Confirm `ADMIN_PASSWORD` / `AUTH_SECRET` and the `PRESTIGE_KV` binding, then redeploy.
2. Open `/login/` and authenticate with the dashboard password.
3. Submit a test enquiry without marketing consent; confirm **Enquiry only**.
4. Submit another with marketing consent checked; confirm **Marketing opted in**.
5. Update a lead status and notes; refresh to verify persistence.
6. Export opted-in leads; verify only the second test appears.
7. Sign out and verify the dashboard returns to login.

Treat enquiry details as personal data. Restrict Cloudflare access, define a retention period, honour opt-out requests, and delete records when no longer needed. Rotating `AUTH_SECRET` invalidates existing sessions.
