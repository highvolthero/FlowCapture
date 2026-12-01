import JSZip from 'jszip';
import type {Guide, Step} from '../types/guide';
import {renderStepForExport} from '../utils/canvasRenderer';
import {sanitizeExternalUrl} from '../utils/url';

function safeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'flowcapture-guide'
  );
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getImageExt(dataUrl: string): string {
  if (/^data:image\/png[;,]/i.test(dataUrl)) return 'png';
  if (/^data:image\/webp[;,]/i.test(dataUrl)) return 'webp';
  return 'jpg';
}

export async function buildMarkdownContent(
  guide: Guide,
  steps: Step[],
  imageMode: 'folder' | 'inline' | 'clipboard'
): Promise<{markdown: string; images: Array<{filename: string; bytes: Uint8Array}>}> {
  const lines: string[] = [];
  const images: Array<{filename: string; bytes: Uint8Array}> = [];

  lines.push(`# ${guide.title || 'Untitled Workflow Guide'}`);
  lines.push('');
  lines.push(
    `*Source: ${guide.website || 'Local Workspace'} · Created ${new Date(
      guide.createdAt
    ).toLocaleDateString()} · ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}*`
  );
  lines.push('');

  if (guide.description?.trim()) {
    lines.push(guide.description.trim());
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const num = i + 1;
    lines.push(`## ${num}. ${step.instruction}`);
    lines.push('');

    const safeUrl = sanitizeExternalUrl(step.url);
    if (safeUrl) {
      lines.push(`Page: [${step.pageTitle || safeUrl}](${safeUrl})`);
      lines.push('');
    }

    if (step.notes?.trim()) {
      lines.push(`> ${step.notes.trim().replace(/\n/g, '\n> ')}`);
      lines.push('');
    }

    if (step.screenshot && imageMode !== 'clipboard') {
      const rendered = await renderStepForExport(step);
      if (rendered) {
        if (imageMode === 'folder') {
          const ext = getImageExt(rendered);
          const filename = `images/step-${num}.${ext}`;
          images.push({filename, bytes: dataUrlToUint8Array(rendered)});
          lines.push(`![Step ${num}](${filename})`);
          lines.push('');
        } else {
          lines.push(`![Step ${num}](${rendered})`);
          lines.push('');
        }
      }
    }
  }

  return {markdown: lines.join('\n'), images};
}

export async function exportGuideToMarkdown(
  guide: Guide,
  selectedSteps?: Step[],
  packageWithImages = true
): Promise<void> {
  const steps = (selectedSteps && selectedSteps.length > 0 ? selectedSteps : guide.steps)
    .slice()
    .sort((a, b) => a.order - b.order);

  const slug = safeFileSlug(guide.title);

  if (packageWithImages && steps.some((s) => Boolean(s.screenshot))) {
    const {markdown, images} = await buildMarkdownContent(guide, steps, 'folder');
    const zip = new JSZip();
    zip.file(`${slug}.md`, markdown);
    for (const img of images) {
      zip.file(img.filename, img.bytes);
    }
    const blob = await zip.generateAsync({type: 'blob'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-markdown.zip`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    return;
  }

  const {markdown} = await buildMarkdownContent(guide, steps, 'inline');
  const blob = new Blob([markdown], {type: 'text/markdown;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.md`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
