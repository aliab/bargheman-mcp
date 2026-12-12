# bargheman-mcp — notes for AI assistants

MCP server + CLI for bargheman.com (برق من). Plain Node ESM (Node 22+), no build step. Entry:
`bin/bargheman-mcp.js` (no args = stdio MCP server, otherwise the CLI in `src/cli.js`). Tools live in
`src/server.js`, HTTP client in `src/api.js`, session save/verify in `src/auth.js`, browser login in
`src/browser-login.js`, client registration in `src/clients.js`, config handling in `src/config.js`,
Jalali dates in `src/jalali.js`. Tests: `npm test` (node:test).

## Helping a user get set up

1. `npx -y github:aliab/bargheman-mcp status` (or `npm run status` in a clone): exit code 1 = not logged in or expired.
2. To log in, use the MCP `login` tool, or run `... login` in a terminal. It opens a temporary browser window on
   bargheman.com/auth, the **user** logs in (mobile + SMS code), and the session is read from localStorage over
   CDP and saved. Login itself cannot be automated: the site uses reCAPTCHA v3 on `/api/otp/*`. Never try to get
   around it. Never ask for the token in chat, and never print it.
3. Connect AI apps: `... connect` finds and configures every supported app (`src/clients.js`), or name them:
   `connect claude-desktop chatgpt cursor vscode …`. `install` prints the JSON. Apps must be restarted.
   Claude Desktop users can install `bargheman.mcpb` from the latest release instead (built by
   `npm run build:mcpb`, attached by `.github/workflows/release.yml` on `v*` tags).

The config lives in `~/.config/bargheman-mcp/config.json` (`%APPDATA%` on Windows, `BARGHEMAN_CONFIG` overrides).
The server re-reads it on every tool call, so a new login needs no restart.

## API facts

- Base `https://api.bargheman.com`, auth `Authorization: Bearer <JWT>` (the JWT is in localStorage `user._token`).
- Response envelope `{ status, message, data, error: [{ ErrorCode, ErrorMsg }] }`. HTTP 401 / ErrorCode 561 =
  invalid or expired token.
- Protected by reCAPTCHA (do not call): `/api/otp/sendCode`, `/api/otp/verifyCode`, `/api/users/verify`,
  `/api/payment/GetTransactionPspData`, `/api/ebills/GetPowerBillData/limited/v2`.
- Keep tools read-only. Payment, request-filing and bill add/remove endpoints exist but are deliberately not exposed.
- Never commit personal data: tokens, mobile numbers, bill ids, real API responses.
