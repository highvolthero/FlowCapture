import {jsPDF} from 'jspdf';
import type {Guide, Step} from '../types/guide';
import {renderStepForExport} from '../utils/canvasRenderer';

function getImageDimensions(dataUrl: string): Promise<{width: number; height: number}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({width: img.naturalWidth || 1280, height: img.naturalHeight || 720});
    img.onerror = () => resolve({width: 1280, height: 720});
    img.src = dataUrl;
  });
}

function getPdfImageFormat(dataUrl: string): 'PNG' | 'JPEG' | null {
  if (/^data:image\/png[;,]/i.test(dataUrl)) return 'PNG';
  if (/^data:image\/jpe?g[;,]/i.test(dataUrl)) return 'JPEG';
  return null;
}

async function normalizeForPdf(dataUrl: string): Promise<{dataUrl: string; format: 'PNG' | 'JPEG'}> {
  const detected = getPdfImageFormat(dataUrl);
  if (detected) {
    return {dataUrl, format: detected};
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1280;
      canvas.height = img.naturalHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        resolve({dataUrl: canvas.toDataURL('image/jpeg', 0.92), format: 'JPEG'});
        return;
      }
      resolve({dataUrl, format: 'JPEG'});
    };
    img.onerror = () => resolve({dataUrl, format: 'JPEG'});
    img.src = dataUrl;
  });
}

function safeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'flowcapture-guide'
  );
}

export async function exportGuideToPdf(guide: Guide, selectedSteps?: Step[]): Promise<void> {
  const steps = (selectedSteps && selectedSteps.length > 0 ? selectedSteps : guide.steps)
    .slice()
    .sort((a, b) => a.order - b.order);

  const doc = new jsPDF({orientation: 'portrait', unit: 'pt', format: 'a4'});
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 44;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 52;

  let cursorY = 54;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(guide.title || 'Untitled Guide', contentW) as string[];
  doc.text(titleLines, marginX, cursorY);
  cursorY += titleLines.length * 24 + 4;

  // Metadata
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  const createdStr = new Date(guide.createdAt).toLocaleDateString();
  doc.text(
    `${guide.website || 'Local Workspace'}  ·  ${createdStr}  ·  ${steps.length} ${
      steps.length === 1 ? 'step' : 'steps'
    }`,
    marginX,
    cursorY
  );
  cursorY += 18;

  if (guide.description?.trim()) {
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    const descLines = doc.splitTextToSize(guide.description.trim(), contentW) as string[];
    doc.text(descLines, marginX, cursorY);
    cursorY += descLines.length * 15 + 10;
  }

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, cursorY, pageW - marginX, cursorY);
  cursorY += 22;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepNumber = i + 1;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const instrLines = doc.splitTextToSize(`${stepNumber}. ${step.instruction}`, contentW) as string[];
    const noteLines = step.notes?.trim()
      ? (doc.splitTextToSize(step.notes.trim(), contentW - 14) as string[])
      : [];

    let imgData: string | null = null;
    let imgFormat: 'PNG' | 'JPEG' = 'JPEG';
    let imgDrawW = 0;
    let imgDrawH = 0;

    if (step.screenshot) {
      const rendered = await renderStepForExport(step);
      if (rendered) {
        const normalized = await normalizeForPdf(rendered);
        imgData = normalized.dataUrl;
        imgFormat = normalized.format;
        const dims = await getImageDimensions(imgData);
        const aspect = dims.height / dims.width;
        imgDrawW = contentW;
        imgDrawH = Math.min(340, imgDrawW * aspect);
        if (imgDrawW * aspect > 340) {
          imgDrawH = 340;
          imgDrawW = imgDrawH / aspect;
        }
      }
    }

    const blockHeight =
      instrLines.length * 16 +
      (noteLines.length > 0 ? noteLines.length * 14 + 8 : 0) +
      (imgData ? imgDrawH + 22 : 12);

    if (cursorY + blockHeight > bottomLimit && cursorY > 90) {
      doc.addPage();
      cursorY = 50;
    }

    // Step instruction
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(instrLines, marginX, cursorY);
    cursorY += instrLines.length * 16 + 4;

    // Optional note
    if (noteLines.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(noteLines, marginX + 10, cursorY);
      cursorY += noteLines.length * 14 + 6;
    }

    // Annotated screenshot
    if (imgData) {
      const imgDrawX = marginX + (contentW - imgDrawW) / 2;
      doc.setDrawColor(226, 232, 240);
      doc.rect(imgDrawX, cursorY, imgDrawW, imgDrawH);
      doc.addImage(imgData, imgFormat, imgDrawX, cursorY, imgDrawW, imgDrawH);
      cursorY += imgDrawH + 22;
    } else {
      cursorY += 10;
    }
  }

  // Stamp page numbers in footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageH - 36, pageW - marginX, pageH - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Generated with FlowCapture', marginX, pageH - 20);
    doc.text(`Page ${p} of ${totalPages}`, pageW - marginX, pageH - 20, {align: 'right'});
  }

  doc.save(`${safeFileSlug(guide.title)}.pdf`);
}
