import type {Guide, Step} from '../types/guide';
import {renderStepForExport} from '../utils/canvasRenderer';
import {escapeHtml, sanitizeExternalUrl} from '../utils/url';

function safeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'flowcapture-guide'
  );
}

export async function exportGuideToHtml(guide: Guide, selectedSteps?: Step[]): Promise<void> {
  const steps = (selectedSteps && selectedSteps.length > 0 ? selectedSteps : guide.steps)
    .slice()
    .sort((a, b) => a.order - b.order);

  const renderedImages = await Promise.all(
    steps.map((step) => (step.screenshot ? renderStepForExport(step) : Promise.resolve(null)))
  );

  const createdStr = new Date(guide.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const stepSections = steps
    .map((step, index) => {
      const img = renderedImages[index];
      const safeUrl = sanitizeExternalUrl(step.url);
      const urlLine = safeUrl
        ? `<a class="step-url" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
            safeUrl
          )}</a>`
        : '';
      const notesBlock = step.notes?.trim()
        ? `<p class="step-note">${escapeHtml(step.notes.trim())}</p>`
        : '';
      const imgBlock = img
        ? `<div class="shot-wrap"><img src="${img}" alt="Step ${index + 1}: ${escapeHtml(
            step.instruction
          )}" /></div>`
        : '';

      return `
      <article class="step-card">
        <div class="step-header">
          <span class="step-num">${index + 1}</span>
          <div class="step-meta">
            <h2>${escapeHtml(step.instruction)}</h2>
            ${urlLine}
          </div>
        </div>
        ${notesBlock}
        ${imgBlock}
      </article>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(guide.title || 'FlowCapture Guide')}</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #ffffff;
      --card: #f8fafc;
      --text: #0f172a;
      --muted: #64748b;
      --border: #e2e8f0;
      --accent: #4f46e5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 20px 64px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
    }
    main { max-width: 860px; margin: 0 auto; }
    header {
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 32px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 28px;
      line-height: 1.25;
      letter-spacing: -0.02em;
    }
    .meta {
      font-size: 13px;
      color: var(--muted);
    }
    .desc {
      margin: 14px 0 0;
      font-size: 15px;
      color: #334155;
    }
    .step-card {
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 20px;
      background: var(--bg);
      break-inside: avoid;
    }
    .step-header {
      display: flex;
      align-items: flex-start;
      gap: 14px;
    }
    .step-num {
      flex-shrink: 0;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: var(--accent);
      color: #fff;
      font-weight: 600;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-variant-numeric: tabular-nums;
    }
    .step-meta { min-width: 0; flex: 1; }
    .step-meta h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.45;
    }
    .step-url {
      display: inline-block;
      margin-top: 4px;
      font-size: 12px;
      color: var(--muted);
      text-decoration: none;
      word-break: break-all;
    }
    .step-url:hover { text-decoration: underline; }
    .step-note {
      margin: 12px 0 0 42px;
      padding: 10px 14px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 14px;
      color: #334155;
    }
    .shot-wrap {
      margin-top: 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      background: var(--card);
    }
    .shot-wrap img {
      display: block;
      width: 100%;
      height: auto;
    }
    footer {
      margin-top: 40px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .step-card { box-shadow: none; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(guide.title || 'Untitled Workflow Guide')}</h1>
      <div class="meta">${escapeHtml(guide.website || 'Local Workspace')} · ${escapeHtml(
    createdStr
  )} · ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}</div>
      ${guide.description?.trim() ? `<p class="desc">${escapeHtml(guide.description.trim())}</p>` : ''}
    </header>
    <section>
      ${stepSections}
    </section>
    <footer>
      <span>Exported from FlowCapture</span>
      <span>${steps.length} steps</span>
    </footer>
  </main>
</body>
</html>`;

  const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileSlug(guide.title)}.html`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
