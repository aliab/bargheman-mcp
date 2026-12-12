# Security policy

## Reporting a vulnerability

Please report security problems privately, through
[GitHub private vulnerability reporting](https://github.com/aliab/bargheman-mcp/security/advisories/new).
Don't open a public issue. You'll get a reply within a week.

**Never include a real bargheman.com token, mobile number or bill id in a report, issue or pull request.**

## What this project does with your data

- The session token is stored only in the local config file, with mode `600` (see [docs/login.md](docs/login.md)).
- The token is sent only to `https://api.bargheman.com`.
- The login window uses a temporary browser profile, deleted right after login. Its DevTools port listens on
  `127.0.0.1` only, and only while the window is open.
- Data tools are read-only. Payment and account-changing endpoints aren't implemented.
- There is no telemetry and no third-party service.
