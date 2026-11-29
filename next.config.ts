import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  // Zen (Aikido's in-app firewall) only supports Next.js in standalone output, and it is
  // preloaded into the server process rather than imported, so nothing in src/ references it.
  // See AIKIDO.md for the whole picture.
  output: "standalone",

  // Zen instruments a database driver by patching the module the server actually requires at
  // runtime. A driver that Next bundles into the server build is invisible to it, so the
  // ClickHouse client has to stay external for SQL injection detection to see our queries.
  serverExternalPackages: ["@clickhouse/client"],

  // Nothing imports @aikidosec/firewall, so file tracing would never copy it into
  // .next/standalone and the `-r` preload would fail to resolve. Both globs are listed because
  // pnpm installs the package as a symlink into .pnpm.
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/@aikidosec/firewall/**/*",
      "./node_modules/.pnpm/@aikidosec+firewall@*/node_modules/@aikidosec/firewall/**/*",
    ],
  },

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
