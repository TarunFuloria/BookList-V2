# Listbook MCP server

Listbook (MyDeepwork) has a remote **Model Context Protocol** server. Any MCP client that supports remote servers (Claude, ChatGPT, Cursor, Windsurf, VS Code, custom agents) connects with **one URL**. No config file, no password in the config.

## Connect

1. In your AI app, add a custom connector / remote MCP server.
2. Paste the URL:

   ```
   https://<your-domain>/api/mcp
   ```

   Locally: `http://localhost:5016/api/mcp`.
3. The app opens the Listbook sign-in page. Sign in with your Listbook username and password (or 4-digit PIN).
4. You're sent back to the app. It is connected as you.

For clients that take a JSON config, the whole entry is just the URL:

```json
{
  "mcpServers": {
    "listbook": { "url": "https://<your-domain>/api/mcp" }
  }
}
```

## How it works

- Transport: Streamable HTTP, stateless, at `POST /api/mcp`. A server restart never breaks a connection.
- A call with no token gets `401` with `WWW-Authenticate: Bearer resource_metadata=".../api/.well-known/oauth-protected-resource"`. That starts the client's OAuth sign-in.
- OAuth 2.1 with PKCE (S256) and dynamic client registration:
  - Protected resource metadata: `/api/.well-known/oauth-protected-resource`
  - Authorization server metadata (issuer `https://<your-domain>/api`): `/api/.well-known/oauth-authorization-server`, `/api/.well-known/openid-configuration`, and the RFC 8414 root paths `/.well-known/oauth-authorization-server/api` and `/.well-known/openid-configuration/api`
  - `POST /api/oauth/register`, `GET|POST /api/oauth/authorize`, `POST /api/oauth/token`
- Redirect URLs must be `https`, `http` on localhost, or an app scheme (for example `cursor://`).
- Access tokens last 1 hour. Refresh tokens last 90 days. Both are MCP-only: the app's own API refuses them, and the MCP server refuses app session tokens.
- Changing your password or PIN, or an admin turning the account off, ends every MCP connection for that account.

Only `/api/*` needs to reach the backend. Clients also ask for three root paths first (`/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-authorization-server/api`, `/.well-known/openid-configuration/api`). The web app serves static copies of them from `frontend/public/.well-known/`. If you change the discovery metadata in `backend/src/mcp/oauth.js`, run `node backend/scripts/write-well-known.mjs`; a backend test fails until you do. To serve them from the backend instead, add `deploy/nginx/mcp-well-known.conf` to the nginx site.

## Tools

Every tool acts as the signed-in user.

- Board: `get_board`, `get_board_stats`, `get_current_user`, `search_all`
- Lists: `list_lists`, `get_list`, `create_list`, `manage_list`
- Todos: `list_todos`, `add_todo`, `update_todo`, `delete_todo`, `move_or_clean_todos`
- Notes: `list_notes`, `get_note`, `manage_note`
- CRM: `crm_get_dashboard`, `crm_manage_member`, `crm_manage_followup`, `crm_manage_session`, `crm_list_expiring`
- Sharing: `manage_share`
- Admin: `admin_manage_users`
- Backups and history: `get_backups`, `create_backup`, `get_activity_logs`, `undo_activity_log`
- Journal: `journal_get_entries`, `journal_set_entry`
