# NEXORA AI integrations

## Shared account-connection model

NEXORA uses a server-side authorization flow. A user signs in to NEXORA, chooses **Connect account**, authorizes NEXORA on the provider's official consent page, and returns to NEXORA. User access tokens are encrypted before being stored in the existing D1 `integration_connections` table. A user never pastes a provider API key into the public NEXORA site.

## Cloudflare Worker

Worker: `nexora-ai-backend-v2`

Base URL: `https://nexora-ai-backend-v2.mayankhindubro.workers.dev`

Existing secrets:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `INTEGRATION_ENCRYPTION_KEY`

The generic OAuth adapter expects a client ID and client secret for each configured provider, saved as Worker secrets (not in GitHub or frontend files):

| Provider | Cloudflare secret names |
|---|---|
| Microsoft | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| GitLab | `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET` |
| Slack | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` |
| Discord | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| Zoom | `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` |
| Notion | `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET` |
| Dropbox | `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` |
| Box | `BOX_CLIENT_ID`, `BOX_CLIENT_SECRET` |
| Asana | `ASANA_CLIENT_ID`, `ASANA_CLIENT_SECRET` |
| Atlassian/Jira | `JIRA_CLIENT_ID`, `JIRA_CLIENT_SECRET` |
| Linear | `LINEAR_CLIENT_ID`, `LINEAR_CLIENT_SECRET` |
| Figma | `FIGMA_CLIENT_ID`, `FIGMA_CLIENT_SECRET` |
| Miro | `MIRO_CLIENT_ID`, `MIRO_CLIENT_SECRET` |
| Canva | `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` |
| Airtable | `AIRTABLE_CLIENT_ID`, `AIRTABLE_CLIENT_SECRET` |
| HubSpot | `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET` |
| Salesforce | `SALESFORCE_CLIENT_ID`, `SALESFORCE_CLIENT_SECRET` |
| monday.com | `MONDAY_CLIENT_ID`, `MONDAY_CLIENT_SECRET` |
| Todoist | `TODOIST_CLIENT_ID`, `TODOIST_CLIENT_SECRET` |
| WordPress.com | `WORDPRESS_CLIENT_ID`, `WORDPRESS_CLIENT_SECRET` |

## OAuth callback URLs

Register the exact callback URL shown for each provider:

`https://nexora-ai-backend-v2.mayankhindubro.workers.dev/oauth/PROVIDER/callback`

Replace `PROVIDER` with the provider key in the table (for example, `github`, `microsoft`, or `notion`). Google keeps its existing callback:

`https://nexora-ai-backend-v2.mayankhindubro.workers.dev/oauth/google/callback`

Each provider developer app must enable the APIs and scopes requested by NEXORA. Some providers require app verification, administrator consent, business eligibility, or review before public users can connect.

## Implemented tool actions

- Gmail: inbox search, read a message, save an email draft.
- GitHub: list repositories, search issues, create an issue.
- Notion: search pages, create a page inside a selected parent page.
- Microsoft 365: list Outlook messages, save an Outlook draft, list calendar events, OneDrive files and joined Teams, search SharePoint sites.

## Special connection methods still to implement

These services do not use the current generic OAuth adapter and need their own official connection flow: Telegram, WhatsApp Business, Trello (OAuth 1.0a), Adobe Acrobat, Shopify (store-specific authorization), Stripe Connect, Zapier, and Make.

## Important

A successful account connection does not automatically mean every feature for that service is complete. Only show a tool as available after its provider API adapter is implemented and tested. Never put client secrets or user access tokens in frontend code, GitHub, localStorage, or chat messages.
