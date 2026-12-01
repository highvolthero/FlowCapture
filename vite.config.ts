import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {build as esbuild} from 'esbuild';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import {defineConfig, type ViteDevServer} from 'vite';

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
      // Bundles MV3 background service worker, content script, and downloadable extension zip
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

          await esbuild({
            entryPoints: [path.resolve(__dirname, 'src/background/index.ts')],
            bundle: true,
            format: 'esm',
            platform: 'browser',
            target: 'chrome120',
            outfile: path.resolve(distDir, 'background.js'),
            minify: true,
          });

          await esbuild({
            entryPoints: [path.resolve(__dirname, 'src/content/index.ts')],
            bundle: true,
            format: 'iife',
            platform: 'browser',
            target: 'chrome120',
            outfile: path.resolve(distDir, 'content.js'),
            minify: true,
          });

          // Remove crossorigin attributes in extension HTML pages for clean MV3 loading
          for (const htmlName of ['popup.html', 'dashboard.html']) {
            const htmlPath = path.join(distDir, htmlName);
            if (fs.existsSync(htmlPath)) {
              const raw = fs.readFileSync(htmlPath, 'utf8');
              const cleaned = raw.replace(/\s+crossorigin(?:="[^"]*")?/g, '');
              fs.writeFileSync(htmlPath, cleaned, 'utf8');
            }
          }

          // Package ready-to-load Chrome extension zip for web preview download
          const zip = new JSZip();
          addDirToZip(zip, distDir, distDir);
          const zipBuffer = await zip.generateAsync({type: 'nodebuffer'});
          fs.writeFileSync(path.join(distDir, 'flowcapture-extension.zip'), zipBuffer);
        },
      },
      // Serve pre-built extension zip in dev mode
      {
        name: 'serve-extension-zip-dev',
        configureServer(server: ViteDevServer) {
          server.middlewares.use('/flowcapture-extension.zip', (_req, res, next) => {
            const zipPath = path.resolve(__dirname, 'dist/flowcapture-extension.zip');
            if (fs.existsSync(zipPath)) {
              res.setHeader('Content-Type', 'application/zip');
              res.setHeader('Content-Disposition', 'attachment; filename="flowcapture-extension.zip"');
              res.end(fs.readFileSync(zipPath));
              return;
            }
            next();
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
