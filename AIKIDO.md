# Zen by Aikido

[Zen](https://www.aikido.dev/zen) is Aikido's in-app firewall: a Node.js agent that patches the
runtime from the inside, so it sees the actual SQL string, the actual path, the actual outbound
URL a request produced — not a pattern in the HTTP body like a WAF does.

This app runs it in front of a public, unauthenticated `POST /api/codes`, which is the part of
the shelf most worth protecting.

## How it is wired in

Zen is **not imported anywhere in `src/`**. It patches Node's own modules, so it has to be
loaded into the process before Next.js is, and Next's build makes `import` unworkable for that
(`middleware.ts` and `instrumentation.ts` are both documented as not working). The whole
integration is therefore configuration:

| File | What it does |
| --- | --- |
| `package.json` | `@aikidosec/firewall` pinned exactly (`1.9.1`); `dev` and `start` preload it via `NODE_OPTIONS='-r @aikidosec/firewall/instrument'` |
| `next.config.ts` | `output: "standalone"` (Zen's only supported Next.js output), `serverExternalPackages`, and an `outputFileTracingIncludes` entry |
| `apphosting.yaml` | `NODE_OPTIONS` at runtime, plus the commented-out `AIKIDO_TOKEN` / `AIKIDO_BLOCK` |

Two of those are easy to get wrong and silently lose protection:

- **`outputFileTracingIncludes`** — nothing imports the package, so Next's file tracing has no
  reason to copy it into `.next/standalone`, and the `-r` preload would fail to resolve and take
  the server down on boot. Both the symlink and the real `.pnpm` path are listed because pnpm
  installs it as a symlink.
- **`serverExternalPackages: ["@clickhouse/client"]`** — Zen instruments a database driver by
  patching the module the server requires at runtime. A driver Next bundles into the server
  build is invisible to it.

## Running it

```sh
pnpm build && pnpm start      # standalone server, exactly as Cloud Run runs it
AIKIDO_DEBUG=true pnpm start  # prints which sinks Zen hooked
```

With no token Zen starts in monitoring-only mode and reports nothing upstream:

```
AIKIDO: Starting agent v1.9.1...
AIKIDO: Dry mode enabled, no requests will be blocked!
AIKIDO: No token provided, disabling reporting.
```

## Connecting the dashboard

1. Aikido dashboard → **Zen** → **Apps** → **Add app** → generate a runtime token (`AIK_RUNTIME_…`).
2. `firebase apphosting:secrets:set aikido-token`
3. Uncomment the `AIKIDO_TOKEN` block in `apphosting.yaml` and deploy.
4. Leave it in detection-only mode until the dashboard looks clean, then uncomment
   `AIKIDO_BLOCK: "true"`.

Worth turning on once the token is live, because this app has no auth on submissions:

- **Rate limiting** on `POST /api/codes` — by IP, configured per endpoint in the dashboard.
  Zen answers 429 itself, before the handler runs.
- **Blocking known threat actors and bots**, which is the cheapest win for a public form.

Rate limiting *by user ID* and blocking individual users are not available here: both need
`setUser()`, which Zen does not support on Next.js because of how Next bundles.

## What Zen actually covers in this app

Reachable and protected: SSRF on the outbound Tavily call, path traversal, command injection,
prototype pollution, JS injection, bot and threat-actor blocking, IP rate limiting.

**SQL injection detection does not currently fire on our ClickHouse queries.** Zen's README
lists `@clickhouse/client` 1.x as supported, but `sinks/ClickHouse.js` hooks the
`@clickhouse/client-common` package, and `@clickhouse/client` 1.25.0 no longer has it — the
common code was folded into `@clickhouse/client/dist/client.js`, and the hook never matches.
Nothing is lost in practice: every query in `src/lib/` goes through ClickHouse `query_params`
(`{id:UUID}`, `{company:String}`) and `client.insert()`, so no user input is ever concatenated
into SQL. It is worth reporting to Aikido as a version-range bug.

## If a deploy breaks

The one unverified piece is whether App Hosting's Next.js adapter starts the server with a
working directory where `@aikidosec/firewall` resolves. If it does not, the process exits on
boot and the backend serves errors. Check the Cloud Run logs for `AIKIDO: Starting agent`;
to roll back, delete the `NODE_OPTIONS` entry from `apphosting.yaml` and redeploy.
