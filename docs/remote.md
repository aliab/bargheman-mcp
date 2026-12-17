# Remote mode: use it from the web and mobile apps

Claude on the web and on phones (including Claude Duet), and other cloud apps, can only reach an MCP server that
has a public `https://` address. `serve-http` runs the same server over
[Streamable HTTP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#streamable-http), and a
free [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) gives it
a public address without opening any port on your router.

## Why it has to run on your own computer

bargheman.com does not answer requests from outside Iran, so a cloud host (Vercel, Cloudflare Workers, a VPS
abroad) cannot reach it. The login also needs you, on a real browser, with an SMS code. So the server runs on an
always-on computer in Iran (a Mac mini, an old MacBook), and only the tunnel is in the cloud:

```text
Claude (cloud) ──https──▶ Cloudflare ──tunnel──▶ your computer :8787 ──direct (Iranian IP)──▶ api.bargheman.com
```

## Security

- The endpoint is `https://<host>/mcp/<secret>`, where the secret is 256 random bits made on first run and kept in
  your config file (mode 600). Treat the whole URL like a password: anyone who has it can read your bills,
  address-level outages, payments and profile. Any other path answers `404`.
- Apps that can send headers may use `https://<host>/mcp` with `Authorization: Bearer <secret>` instead.
- In remote mode the `login` and `switch_session` tools are left out, so every tool is read-only.
- The server listens on `127.0.0.1` only; the tunnel is the only way in.
- Make a new secret at any time with `http-url --rotate` (the old URL stops working at once).

## Setup on a Mac

You need [Node.js 22+](https://nodejs.org) and [Homebrew](https://brew.sh).

### 1. Get the code and log in

```bash
git clone https://github.com/aliab/bargheman-mcp.git ~/bargheman-mcp
cd ~/bargheman-mcp && npm ci
node bin/bargheman-mcp.js login        # skip if you are already logged in; the session is shared
```

### 2. Let bargheman.com go direct, outside the VPN

If a VPN or proxy app (Throne, v2rayN, Clash, …) is on, add a rule that sends `bargheman.com` and all its
subdomains **direct**. In rule syntax that is usually `domain:bargheman.com` (sing-box: `domain_suffix:
bargheman.com`). Then check, with the VPN still on:

```bash
node bin/bargheman-mcp.js status       # "live check: OK" means the route works
```

### 3. Run the HTTP server

```bash
node bin/bargheman-mcp.js serve-http   # listens on http://127.0.0.1:8787
curl http://127.0.0.1:8787/healthz     # in another terminal: {"ok":true,…}
```

### 4. Give it a public address with Cloudflare Tunnel

```bash
brew install cloudflared
```

**Stable address (recommended).** Needs a domain that uses Cloudflare DNS (a free Cloudflare account is enough).
Replace `barghe.example.com` with a subdomain of your own domain:

```bash
cloudflared tunnel login                                  # pick the domain in the browser
cloudflared tunnel create bargheman
cloudflared tunnel route dns bargheman barghe.example.com
cloudflared tunnel run --url http://127.0.0.1:8787 bargheman
```

**Quick test, no domain.** The address changes every time it restarts, so use it only to try things out:

```bash
cloudflared tunnel --url http://127.0.0.1:8787            # prints https://<random>.trycloudflare.com
```

### 5. Add it to Claude

```bash
node bin/bargheman-mcp.js http-url --base https://barghe.example.com
```

Copy the printed URL. In Claude, open *Settings → Connectors* (in Claude Duet: *Settings → Plugins*, or
*Connections*), choose **Add custom connector**, paste the URL and leave the OAuth fields empty.

### 6. Keep it running

Save this as `~/Library/LaunchAgents/com.bargheman.mcp.plist`, with the paths from `which node` and your home
folder:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.bargheman.mcp</string>
  <key>ProgramArguments</key>
  <array>
    <string>/opt/homebrew/bin/node</string>
    <string>/Users/YOU/bargheman-mcp/bin/bargheman-mcp.js</string>
    <string>serve-http</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>/tmp/bargheman-mcp.log</string>
</dict>
</plist>
```

```bash
launchctl load ~/Library/LaunchAgents/com.bargheman.mcp.plist
```

For the tunnel, `sudo cloudflared service install` runs it as a system service (it reads
`~/.cloudflared/config.yml`; see Cloudflare's docs), or make a second plist for
`cloudflared tunnel run --url http://127.0.0.1:8787 bargheman`.

The Mac must not sleep: *System Settings → Battery/Energy → Prevent automatic sleeping when the display is off*.

## When the session expires

About once a month the tools say the session expired. Run `node bin/bargheman-mcp.js login` on the Mac. No
restart is needed.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Tools say `Network error calling /api/...` | bargheman.com is going through the VPN. Fix the direct rule (step 2), then run `status`. |
| Claude says it can't connect | Check `curl https://<host>/healthz` from your phone's browser. If that fails, the tunnel is down. |
| `cloudflared` can't connect from Iran | Try `--protocol http2`, or let the VPN carry the tunnel (only bargheman.com must go direct). |
| The URL leaked | `node bin/bargheman-mcp.js http-url --rotate`, restart `serve-http`, and update the connector URL. |
