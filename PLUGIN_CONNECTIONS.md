# NEXORA AI Plugin Connections

## Current integration

- Gmail: Google OAuth connection flow is implemented.
- Google Drive, Google Calendar and GitHub: listed as future integrations; they are not connectable yet.
- Gmail email search/read/draft tools are not yet exposed in the chat. The current release connects and records the Google account securely only.
- Email sending is not enabled.

## Cloudflare Worker setup

Worker: `nexora-ai-backend-v2`

OAuth callback URL (add this exact URL to the Google OAuth client's **Authorized redirect URIs**):

`https://nexora-ai-backend-v2.mayankhindubro.workers.dev/oauth/google/callback`

Add these Worker secrets in Cloudflare → Workers & Pages → nexora-ai-backend-v2 → Settings → Variables and Secrets:

- `GOOGLE_CLIENT_ID` — OAuth 2.0 Client ID for a Google **Web application**.
- `GOOGLE_CLIENT_SECRET` — matching OAuth client secret.
- `INTEGRATION_ENCRYPTION_KEY` — already generated and stored as a Cloudflare Worker secret; do not replace it unless all stored integration tokens are intentionally invalidated.

The Google OAuth consent screen should include the Gmail scopes requested by NEXORA:
- `openid`
- `email`
- `profile`
- `https://www.googleapis.com/auth/gmail.readonly`
- `https://www.googleapis.com/auth/gmail.compose`

For initial testing, configure the OAuth consent screen for testing and add the account used for testing as a test user. Google may require verification before broad public use of sensitive Gmail scopes.

## Security model

- The Worker validates the signed-in NEXORA user's Supabase access token before starting or listing connections.
- OAuth state is random, stored hashed, short-lived and single-use; PKCE is used.
- Google tokens are encrypted with AES-GCM before they are stored in D1.
- The browser never receives stored Google access or refresh tokens.
- Disconnect removes the saved NEXORA connection. Google-side token revocation will be added before the public integration launch.
