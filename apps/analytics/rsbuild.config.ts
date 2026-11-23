import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { ModuleFederationPlugin } from '@module-federation/enhanced/rspack'

export default defineConfig({
  plugins: [pluginReact()],
  output: {
    minify: {
      jsOptions: {
        minimizerOptions: {
          compress: { pure_funcs: ['console.log', 'console.info', 'console.debug'] },
        },
      },
    },
  },
  server: {
    port: 3008,
    cors: true,
    historyApiFallback: true,
  },
  dev: {
    hmr: true,
    client: {
      host: 'localhost',
      port: '<port>',
      protocol: 'ws',
    },
  },
  html: {
    template: './index.html',
  },
  resolve: {
    alias: {
      '@': './src',
    },
  },
  tools: {
    rspack: (config, { appendPlugins }) => {
      config.output = {
        ...config.output,
        publicPath: 'auto',
      }
      appendPlugins([
        new ModuleFederationPlugin({
          name: 'analytics',
          filename: 'remoteEntry.js',
          exposes: {
            './AnalyticsModule': './src/bootstrap.tsx',
          },
          // Disable DTS generation to avoid errors during first build
          dts: false,
          shared: {
            // Auth - CRITICAL: Share Shell's Amplify instance to prevent split-brain auth state
            '@edforge/auth': { singleton: true, requiredVersion: '0.0.1', eager: true },
            'aws-amplify': { singleton: true, eager: true },
            react: { singleton: true, requiredVersion: '^19.0.0', eager: true },
            'react-dom': { singleton: true, requiredVersion: '^19.0.0', eager: true },
            '@tanstack/react-query': { singleton: true, requiredVersion: '^5.60.0', eager: true },
            '@tanstack/react-router': { singleton: true, requiredVersion: '^1.82.0', eager: true },
            zustand: { singleton: true, requiredVersion: '^5.0.0', eager: true },
            '@edforge/ui': { singleton: true, requiredVersion: '0.0.1', eager: true },
            '@edforge/abac': { singleton: true, requiredVersion: '0.0.1', eager: true },
            '@edforge/types': { singleton: true, requiredVersion: '0.0.1', eager: true },
            '@edforge/theme': { singleton: true, requiredVersion: '0.0.1', eager: true },
            'react-hook-form': { singleton: true, eager: true },
            zod: { singleton: true, eager: true },
            '@hookform/resolvers': { singleton: true, eager: true },
            'framer-motion': { singleton: true, eager: true },
            '@react-spring/web': { singleton: true, eager: true },
          },
        }),
      ])
    },
  },
})

