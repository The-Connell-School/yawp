import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reactRouter } from '@react-router/dev/vite';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { createPreviewIngressReactRouterSsrAliasPlugin } from './vite/preview-ingress-ssr-alias';

const viteDir = path.dirname(fileURLToPath(import.meta.url));
const reactRouterWithPreviewIngress = path.resolve(
  viteDir,
  'vite/react-router-with-preview-ingress.ts'
);
const reactRouterOriginal = fileURLToPath(import.meta.resolve('react-router'));
const devPanelEntryStub = path.resolve(
  viteDir,
  'app/dev-panel/dev-panel-entry.stub.tsx'
);

function omitDevPanelFromProductionBuild(): Plugin {
  const production = process.env.YAWP_ENVIRONMENT === 'production';
  return {
    name: 'yawp-omit-dev-panel-production',
    enforce: 'pre',
    resolveId(source) {
      if (!production) return null;
      if (
        source.endsWith('dev-panel/dev-panel-entry.tsx') ||
        source.endsWith('dev-panel/dev-panel-entry')
      ) {
        return devPanelEntryStub;
      }
      return null;
    },
  };
}

function previewIngressReactRouterSsrAlias(): Plugin {
  return createPreviewIngressReactRouterSsrAliasPlugin({
    reactRouterOriginal,
    reactRouterWithPreviewIngress,
  });
}

function siteLicenseCourseAssetDevGate(): Plugin {
  return {
    name: 'yawp-site-license-course-asset-dev-gate',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void server
          .ssrLoadModule(
            '/app/utils/site-license-course-asset-dev-gate.ts'
          )
          .then((mod) =>
            mod.handleSiteLicenseCourseAssetDevGate(req, res, next)
          )
          .catch(next);
      });
    },
  };
}

function redirectBareAppRoute(): Plugin {
  return {
    name: 'yawp-redirect-bare-app-route',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/app' || req.url?.startsWith('/app?')) {
          const location = `/app/${req.url.slice('/app'.length)}`;
          res.statusCode = 308;
          res.setHeader('Location', location);
          res.end();
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  define: {
    __YAWP_DEV_PANEL_BUILD__: JSON.stringify(
      process.env.YAWP_ENVIRONMENT !== 'production'
    ),
  },
  plugins: [
    omitDevPanelFromProductionBuild(),
    previewIngressReactRouterSsrAlias(),
    siteLicenseCourseAssetDevGate(),
    redirectBareAppRoute(),
    reactRouter(),
    tsconfigPaths(),
  ],
  resolve: {
    conditions: ['import', 'require', ...defaultClientConditions],
    dedupe: [
      'prosemirror-model',
      'prosemirror-state',
      'prosemirror-view',
      'prosemirror-transform',
      'prosemirror-history',
      'prosemirror-keymap',
      'prosemirror-commands',
    ],
  },
  ssr: {
    noExternal: [
      'posthog-js',
      'posthog-js/react',
      // Package dist/ uses extensionless relative imports; bundle for SSR.
      'tiptap-pagination-plus',
    ],
  },
  server: {
    port: Number(process.env.PORT ?? 5176),
    strictPort: true,
    allowedHosts: true, // Allow ngrok to forward twilio webhook calls
  },
});
