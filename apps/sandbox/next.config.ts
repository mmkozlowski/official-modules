import type { NextConfig } from "next";
import { resolveAllowedDevOrigins } from './src/lib/dev-origins'

const isDevelopment = process.env.NODE_ENV !== 'production'
// mercato CLI spawns `next dev` with NODE_ENV=production, so this must not depend on NODE_ENV;
// Next.js ignores allowedDevOrigins outside the dev server anyway.
// Demo only: the tailnet host is hard-coded so the demo works through `tailscale serve`
// without editing .env (an .env change restarts the running dev server).
const DEMO_TAILNET_HOST = 'macbook-pro-mateusz.taild4f545.ts.net'
const allowedDevOrigins = Array.from(new Set([...resolveAllowedDevOrigins(), DEMO_TAILNET_HOST]))
// Demo recording: the Next.js dev indicator ("N" button, bottom-left) is hidden by default.
// Set NEXT_DEV_INDICATOR=true to bring it back while developing.
const showDevIndicator = process.env.NEXT_DEV_INDICATOR === 'true'

const nextConfig: NextConfig = {
  distDir: '.mercato/next',
  experimental: {
    serverMinification: false,
    turbopackMinify: false,
    ...(isDevelopment
      ? {
          preloadEntriesOnStart: false,
        }
      : {}),
  },
  allowedDevOrigins: allowedDevOrigins.length > 0 ? allowedDevOrigins : undefined,
  devIndicators: showDevIndicator ? { position: 'bottom-left' } : false,
  // Transpile @open-mercato packages that have TypeScript in src/
  // Note: @open-mercato/shared is excluded as it has pre-built dist/ files
  transpilePackages: [
    '@open-mercato/core',
    '@open-mercato/ui',
    '@open-mercato/events',
    '@open-mercato/cache',
    '@open-mercato/queue',
    '@open-mercato/search',
    '@open-mercato/content',
    '@open-mercato/onboarding',
    '@open-mercato/ai-assistant',
  ],
  serverExternalPackages: [
    'esbuild',
    '@esbuild/darwin-arm64',
    '@open-mercato/cli',
  ],
  // Mirror server-only env vars that client components must observe. Keep this
  // list minimal — anything added here is inlined into the client bundle.
  env: {
    OM_SEARCH_MIN_LEN: process.env.OM_SEARCH_MIN_LEN,
  },
}

export default nextConfig
