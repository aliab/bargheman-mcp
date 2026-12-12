# Logging in and sessions

bargheman.com has no public API keys. The server uses the same session (a JWT bearer token) that the website
gets when you log in. This page explains how that session is obtained and stored.

## The default: browser login

```bash
npx -y github:aliab/bargheman-mcp login
```

The assistant's `login` tool does the same thing. Here is what happens:

1. A new browser window opens on `https://bargheman.com/auth`. It uses Chrome, Edge, Brave or Chromium,
   whichever is installed first. The window runs on a **temporary, empty profile**, separate from your
   normal browsing.
2. You log in yourself with your mobile number and the SMS code. The site's reCAPTCHA runs as usual; this
   tool doesn't touch it.
3. Once you're logged in, the site stores your session in the page's `localStorage`. The tool reads it through
   the browser's local DevTools port. The port listens only on `127.0.0.1` and exists only while that
   window is open.
4. The token is checked against the API, saved, and the window closes. Then the temporary profile is deleted.

The window waits up to 10 minutes. Closing it cancels the login.

To use a specific browser, set `BARGHEMAN_BROWSER`:

```bash
BARGHEMAN_BROWSER="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" npx -y github:aliab/bargheman-mcp login
```

## Without a Chromium browser: manual login

With only Firefox or Safari, or if the window can't open (for example, over SSH), use:

```bash
npx -y github:aliab/bargheman-mcp login --manual
```

1. Log in on https://bargheman.com/auth in any browser.
2. Open the developer console on that tab (Chrome/Edge: `Cmd+Option+J` or `Ctrl+Shift+J`;
   Firefox: `Cmd+Option+K` or `Ctrl+Shift+K`).
3. Run `copy(localStorage.getItem('user'))`. In Safari, run `localStorage.getItem('user')` and copy the output.
4. Go back to the terminal and press Enter. It reads the clipboard.

For scripts, there are also `login --token '<value>'`, `login --stdin` and `login --from-clipboard`. Each one
accepts either the `localStorage` JSON or a bare JWT.

> **Never paste your token into a chat, an issue or a commit.** It is a full login to your account.

## Where the session is stored

| OS | File |
| --- | --- |
| macOS / Linux | `~/.config/bargheman-mcp/config.json` (or `$XDG_CONFIG_HOME/bargheman-mcp/config.json`) |
| Windows | `%APPDATA%\bargheman-mcp\config.json` |

The file is created with mode `600`, so only your user can read it. Override the location with
`BARGHEMAN_CONFIG=/path/to/file.json`.

```json
{
  "version": 1,
  "apiBase": "https://api.bargheman.com",
  "activeSession": "0912xxxxxxx",
  "sessions": {
    "0912xxxxxxx": {
      "mobile": "0912xxxxxxx",
      "token": "<JWT>",
      "expiresAt": "2027-01-11T13:31:43.000Z",
      "savedAt": "2026-12-12T13:31:44.120Z"
    }
  }
}
```

The server re-reads this file on every tool call. After a new login, nothing needs a restart.

## Expiry

Sessions last about a month. When one expires, the tools return an error that tells the assistant to call
`login`. Ask it to log you in, or run `login` in a terminal.

## Several accounts

Each login is saved under the account's mobile number, or under the name you give it with `--name`.

```bash
npx -y github:aliab/bargheman-mcp login --name parents
npx -y github:aliab/bargheman-mcp use parents
npx -y github:aliab/bargheman-mcp status
```

The assistant can switch accounts too, with `switch_session`. To pin a session for one client, set
`BARGHEMAN_SESSION=<name>` in that client's server `env`.

## Logging out

```bash
npx -y github:aliab/bargheman-mcp logout            # remove the active session from this computer
npx -y github:aliab/bargheman-mcp logout --revoke   # also end it on bargheman.com
```
