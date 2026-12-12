# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-12

### Added

- MCP server with read-only tools for bills, planned outages, outage reports, payments, consumption, meter
  readings, smart-meter load profiles, energy packages, profile, notifications, requests and tickets.
- One-command setup: `npx -y github:aliab/bargheman-mcp setup`.
- Browser login. A temporary browser window opens on bargheman.com, and the session is captured automatically
  once the user logs in, so nothing has to be copied from DevTools.
- `login` MCP tool, so the assistant can start a login when the session expires.
- Manual login fallback (`login --manual`, `--token`, `--stdin`, `--from-clipboard`).
- Support for several accounts (`use`, `switch_session`, `BARGHEMAN_SESSION`).
- Client registration for Claude Code, Claude Desktop and Cursor.

### Changed

- The session is stored in the per-user config directory (`~/.config/bargheman-mcp/config.json`) instead of
  the project folder. An existing `.config` file is migrated automatically.

[Unreleased]: https://github.com/aliab/bargheman-mcp/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/aliab/bargheman-mcp/releases/tag/v1.0.0
