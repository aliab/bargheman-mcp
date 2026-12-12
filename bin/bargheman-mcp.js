#!/usr/bin/env node
// Entry point. With no command (or "serve") it runs the MCP server on stdio; otherwise it is a CLI.
const [, , cmd, ...rest] = process.argv;

if (!cmd || cmd === "serve") {
  const { serve } = await import("../src/server.js");
  await serve();
} else {
  const { runCli } = await import("../src/cli.js");
  await runCli([cmd, ...rest]);
}
