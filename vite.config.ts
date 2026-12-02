import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFile} from 'child_process';
import {build as esbuild, type Plugin} from 'esbuild';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import {defineConfig, type ViteDevServer} from 'vite';

let inFlightZipBuild: Promise<void> | null = null;

function buildExtensionZipOnDemand(rootDir: string): Promise<void> {
  if (inFlightZipBuild) {
    return inFlightZipBuild;
  }
  const viteBin = path.resolve(rootDir, 'node_modules/vite/bin/vite.js');
  inFlightZipBuild = new Promise<void>((resolve, reject) => {
    execFile(
      process.execPath,
      [viteBin, 'build'],
      {
        cwd: rootDir,
        env: {...process.env, FLOWCAPTURE_BUILDING: '1'},
      },
      (err) => {
        inFlightZipBuild = null;
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }
    );
  });
  return inFlightZipBuild;
}

const ignoreCssPlugin: Plugin = {
  name: 'ignore-css-imports',
  setup(build) {
    build.onResolve({filter: /\.css$/}, (args) => ({
      path: args.path,
      namespace: 'ignore-css',
    }));
    build.onLoad({filter: /.*/, namespace: 'ignore-css'}, () => ({
      contents: '',
      loader: 'js',
    }));
  },
};

function addDirToZip(zip: JSZip, rootDir: string, currentDir: string): void {
  const entries = fs.readdirSync(currentDir, {withFileTypes: true});
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      addDirToZip(zip, rootDir, fullPath);
    } else if (
      entry.name !== 'flowcapture-extension.zip' &&
      !relPath.startsWith('src/assets/') &&
      !relPath.startsWith('assets/aistudio/')
    ) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Bundles MV3 background service worker, content script, classic popup script, and downloadable zip
      {
        name: 'build-chrome-extension-scripts',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            fs.mkdirSync(distDir, {recursive: true});
          }
          const aistudioAssets = path.join(distDir, 'assets', 'aistudio');
          if (fs.existsSync(aistudioAssets)) {
            fs.rmSync(aistudioAssets, {recursive: true, force: true});
          }

          // Copy root manifest.json into dist/
          const rootManifest = path.resolve(__dirname, 'manifest.json');
          if (fs.existsSync(rootManifest)) {
            fs.copyFileSync(rootManifest, path.join(distDir, 'manifest.json'));
          }

          // Bundle background.js as single self-contained IIFE service worker
          await esbuild({
            entryPoints: [path.resolve(__dirname, 'src/background/index.ts')],
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'chrome120',
            outfile: path.resolve(distDir, 'background.js'),
            minify: true,
          });

          // Bundle content.js as single self-contained IIFE content script
          await esbuild({
            entryPoints: [path.resolve(__dirname, 'src/content/index.ts')],
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'chrome120',
            outfile: path.resolve(distDir, 'content.js'),
            minify: true,
          });

          // Bundle popup.js as classic single-file IIFE so Chrome popup never depends on ESM chunk loading
          await esbuild({
            entryPoints: [path.resolve(__dirname, 'src/popup/main.tsx')],
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'chrome120',
            jsx: 'automatic',
            plugins: [ignoreCssPlugin],
            define: {'process.env.NODE_ENV': '"production"'},
            outfile: path.resolve(distDir, 'popup.js'),
            minify: true,
          });

          // Rewrite dist/popup.html to use the classic ./popup.js script + compiled stylesheet
          const popupHtmlPath = path.join(distDir, 'popup.html');
          if (fs.existsSync(popupHtmlPath)) {
            const raw = fs.readFileSync(popupHtmlPath, 'utf8');
            const cssMatch = raw.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/);
            const cssTag = cssMatch ? `<link rel="stylesheet" href="${cssMatch[1]}">` : '';
            const rewritten = `<!doctype html>
<html lang="en" style="width: 380px; min-height: 480px;">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FlowCapture</title>
    <style>
      html,
      body {
        width: 380px;
        min-height: 480px;
        margin: 0;
        background: #ffffff;
        color: #0f172a;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
    </style>
    ${cssTag}
  </head>
  <body style="width: 380px; min-height: 480px; margin: 0;" class="w-[380px] min-h-[480px] bg-background text-foreground antialiased overflow-x-hidden">
    <div id="root"><div style="padding: 20px; font-size: 13px; color: #64748b;">Loading FlowCapture…</div></div>
    <script defer src="./popup.js"></script>
  </body>
</html>
`;
            fs.writeFileSync(popupHtmlPath, rewritten, 'utf8');
          }

          // Strip crossorigin from dashboard.html
          const dashboardHtmlPath = path.join(distDir, 'dashboard.html');
          if (fs.existsSync(dashboardHtmlPath)) {
            const raw = fs.readFileSync(dashboardHtmlPath, 'utf8');
            fs.writeFileSync(
              dashboardHtmlPath,
              raw.replace(/\s+crossorigin(?:="[^"]*")?/g, ''),
              'utf8'
            );
          }

          // Package ready-to-load Chrome extension zip atomically
          const zip = new JSZip();
          addDirToZip(zip, distDir, distDir);
          const zipBuffer = await zip.generateAsync({
            type: 'nodebuffer',
            compression: 'DEFLATE',
            compressionOptions: {level: 6},
          });
          const tmpZip = path.join(distDir, 'flowcapture-extension.zip.tmp');
          const finalZip = path.join(distDir, 'flowcapture-extension.zip');
          fs.writeFileSync(tmpZip, zipBuffer);
          fs.renameSync(tmpZip, finalZip);
        },
      },
      // Serve (and auto-build if missing after cold start) the extension zip in dev mode
      {
        name: 'serve-extension-zip-dev',
        configureServer(server: ViteDevServer) {
          const zipPath = path.resolve(__dirname, 'dist/flowcapture-extension.zip');
          if (!fs.existsSync(zipPath) && process.env.FLOWCAPTURE_BUILDING !== '1') {
            void buildExtensionZipOnDemand(__dirname).catch(() => {});
          }

          server.middlewares.use('/flowcapture-extension.zip', async (_req, res, next) => {
            try {
              if (!fs.existsSync(zipPath)) {
                await buildExtensionZipOnDemand(__dirname);
              }
              if (fs.existsSync(zipPath)) {
                const data = fs.readFileSync(zipPath);
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/zip');
                res.setHeader('Content-Length', String(data.length));
                res.setHeader('Cache-Control', 'no-store');
                res.setHeader('X-Content-Type-Options', 'nosniff');
                res.setHeader(
                  'Content-Disposition',
                  'attachment; filename="flowcapture-extension.zip"'
                );
                res.end(data);
                return;
              }
              next();
            } catch (err) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Failed to package extension.',
                })
              );
            }
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs still resolve
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          popup: path.resolve(__dirname, 'popup.html'),
          dashboard: path.resolve(__dirname, 'dashboard.html'),
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
