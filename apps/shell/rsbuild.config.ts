import { fileURLToPath } from 'url'
import path from 'path'
import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { createRequire } from 'module'
import { writeSharedTypesEsm } from './bundler/shared-types-esm'
import { internalTenantDefines } from './bundler/internal-tenants'
import { sampleBuildDefines } from './bundler/sample-build'
import { uatPagesDefines } from './bundler/uat-build'
import { signupDefines } from './bundler/signup-build'

// Load environment variables from .env files
const { publicVars } = loadEnv({ prefixes: ['VITE_'] })

// This build's id: the commit on Vercel, a timestamp otherwise (S1-13 error log, S1-17 worker cache).
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.COMMIT_SHA ?? '').slice(0, 12) || `local-${Date.now().toString(36)}`
// SW_KILL=1: emit a service worker that deletes every cache and unregisters itself.
const SW_KILL = process.env.SW_KILL === '1'

// Get API URL from environment (used for proxy target in dev mode)
const API_URL = process.env.VITE_API_URL
if (!API_URL && process.env.NODE_ENV === 'development') {
  console.warn('[Shell] VITE_API_URL is not set — dev proxy will not work. Set it in .env.local')
}
if (!API_URL && process.env.NODE_ENV === 'production') {
  throw new Error('VITE_API_URL must be set for production builds. Check Vercel environment configuration.')
}

const shellDir = path.dirname(fileURLToPath(import.meta.url))
const shellRequire = createRequire(path.join(shellDir, 'package.json'))
// Every import of @aibrains/shared-types pulled the whole CommonJS package. See bundler/shared-types-esm.ts.
const sharedTypes = writeSharedTypesEsm(shellDir, path.join(shellDir, 'node_modules/.cache/edforge/shared-types.mjs'))
// One zod: the app imports its ES build, the package required the CommonJS one, so both shipped.
const zodEsm = path.join(path.dirname(shellRequire.resolve('zod')), 'index.mjs')

export default defineConfig({
  plugins: [pluginReact()],
  performance: {
    chunkSplit: {
      strategy: 'split-by-experience',
      // Pages load in many small chunks: share any module two of them use (not only
      // ones over 20 KB, the default), and every icon in one chunk, rather than
      // copy it into each page. Measured: ~120 KB gzipped less in all; 1000 over
      // 2000 another 5 KB (lower gains nothing).
      override: {
        minSize: 1000,
        maxAsyncRequests: 60,
        cacheGroups: {
          icons: { name: 'lib-icons', test: /[\\/]node_modules[\\/].*lucide-react[\\/]/, chunks: 'all', priority: 5, enforce: true },
          // The English core strings are their own file, so the shared chunk stays inside the largest-chunk budget.
          langEn: { name: 'lang-en', test: /[\\/]i18n[\\/]src[\\/]locales[\\/]en[\\/](common|auth|nav|settings|dashboard|errors|portal|branding|identifiers)\.json$/, chunks: 'all', priority: 10, enforce: true },
          // SheetJS is fetched only when a file is picked; its name is its own entry in scripts/bundle-budget.json.
          sheetjs: { name: 'sheetjs', test: /[\\/]node_modules[\\/]xlsx[\\/]/, chunks: 'async', priority: 10, enforce: true },
        },
      },
    },
  },
  output: {
    minify: {
      jsOptions: {
        minimizerOptions: {
          compress: { pure_funcs: ['console.log', 'console.info', 'console.debug'] },
        },
      },
    },
  },
  source: {
    define: { ...internalTenantDefines(publicVars), ...sampleBuildDefines(API_URL), ...uatPagesDefines(process.env, API_URL), ...signupDefines(process.env, API_URL), 'import.meta.env.PUBLIC_BUILD_ID': JSON.stringify(BUILD_ID) },
  },
  // Two builds into one dist: the app, and /sw.js (S1-17) with the build id baked in.
  environments: {
    web: {
      source: { entry: { index: './src/main.tsx' } },
      // The title face's Latin cuts (T-1, FS-3): 650 draws every screen's title, 600 the
      // title-2 panel heads; left to load late, 600 swaps in under them (CLS 0.105 on
      // /finance). The Devanagari cuts load when a title needs them.
      performance: { preload: { type: 'all-assets', include: [/anek-latin-6[05]0\.[\w]+\.woff2$/] } },
    },
    sw: {
      source: {
        entry: { sw: './src/sw/sw.ts' },
        define: { __EDFORGE_BUILD_ID__: JSON.stringify(BUILD_ID), __EDFORGE_SW_KILL__: JSON.stringify(SW_KILL) },
      },
      output: {
        target: 'web-worker',
        distPath: { js: '' },
        filename: { js: '[name].js' },
        filenameHash: false,
        cleanDistPath: false,
        copy: [],
      },
      performance: { chunkSplit: { strategy: 'all-in-one' } },
    },
  },
  server: {
    port: 3000,
    cors: true,
    historyApiFallback: true, // Critical for SPA routing
    // Development-only proxy to bypass CORS
    // Only active in dev mode (rsbuild automatically checks NODE_ENV)
    proxy: process.env.NODE_ENV === 'development' && API_URL ? {
      '/api': {
        target: API_URL,
        changeOrigin: true,
        secure: true,
        // Remove /api prefix - target URL already includes /prod
        // /api/users/123 -> /users/123 (then target adds /prod)
        pathRewrite: { '^/api': '' },
        // http-proxy-middleware automatically forwards all headers
        // We don't modify them to avoid corruption during body streaming
        onProxyReq: (_proxyReq, req, _res) => {
          // Log for debugging only - don't modify headers
          if (process.env.NODE_ENV === 'development') {
            const authHeader = req.headers.authorization
            const tenantId = req.headers['x-tenant-id']
            console.log(`[Proxy] ${req.method} ${req.url} -> ${API_URL}${req.url?.replace('/api', '')}`)
            console.log(`[Proxy] Headers - Authorization: ${authHeader ? `${authHeader.substring(0, 30)}...` : 'missing'}, X-Tenant-Id: ${tenantId || 'missing'}`)
          }
        },
        onProxyRes: (proxyRes, req, _res) => {
          // Log response for debugging
          if (process.env.NODE_ENV === 'development') {
            console.log(`[Proxy] Response: ${proxyRes.statusCode} for ${req.method} ${req.url}`)
          }
        },
        onError: (err, _req, _res) => {
          console.error('[Proxy Error]', err.message)
        },
      },
    } : undefined,
  },
  dev: {
    hmr: true,
    // Rsbuild 1.x compiles dynamic imports lazily in dev by default. A module two lazy
    // chunks share (packages/config remote-router, used by every module's router) could
    // then be required before its chunk arrived: "factory is undefined" on a first load.
    lazyCompilation: false,
    // Serve /avatar/* with the Vercel function's own handler (api/_avatar.mjs),
    // so local dev and the e2e suite render the same pictures as a deploy.
    setupMiddlewares: [
      (middlewares) => {
        middlewares.unshift(async (req, res, next) => {
          if (!req.url?.startsWith('/avatar/')) return next()
          try {
            const handlerPath = fileURLToPath(new URL('../../api/_avatar.mjs', import.meta.url))
            const { respond } = (await import(handlerPath)) as { respond: (request: Request) => Response }
            const out = respond(new Request(`http://localhost${req.url}`, { method: req.method }))
            res.statusCode = out.status
            out.headers.forEach((value, key) => res.setHeader(key, value))
            res.end(Buffer.from(await out.arrayBuffer()))
          } catch (err) {
            next(err)
          }
        })
      },
    ],
  },
  html: {
    title: 'EdForge EMIS',
    favicon: './public/favicon.svg',
    template: './index.html',
  },
  resolve: {
    alias: {
      '@': './src',
    },
  },
  tools: {
    rspack: (config) => {
      // Ensure Rspack can resolve workspace packages from the monorepo root node_modules
      // (fixes pnpm symlink resolution on Vercel)
      const monorepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
      config.resolve = {
        ...config.resolve,
        modules: ['node_modules', path.resolve(monorepoRoot, 'node_modules')],
        alias: {
          ...(config.resolve?.alias || {}),
          '@aibrains/shared-types$': sharedTypes.outFile,
          zod$: zodEsm,
        },
      }
      config.module = {
        ...config.module,
        rules: [...(config.module?.rules ?? []), { test: (p: string) => p.startsWith(sharedTypes.dist), sideEffects: false }],
      }
      config.output = {
        ...config.output,
        // '/' (not 'auto') so historyApiFallback never serves index.html when a
        // nested route (e.g. /settings/account) requests a JS asset.
        publicPath: '/',
      }
    },
  },
})

