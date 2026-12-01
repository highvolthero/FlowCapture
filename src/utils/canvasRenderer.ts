import type {Annotation, CropRect, Step} from '../types/guide';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load step screenshot'));
    img.src = src;
  });
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth: number
) {
  const headLength = Math.max(14, lineWidth * 4);
  const angle = Math.atan2(y2 - y1, x2 - x1);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Subtle drop shadow for contrast over busy screenshots
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 4;

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - headLength * 0.65 * Math.cos(angle), y2 - headLength * 0.65 * Math.sin(angle));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLength * Math.cos(angle - Math.PI / 6),
    y2 - headLength * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - headLength * Math.cos(angle + Math.PI / 6),
    y2 - headLength * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export async function renderAnnotatedScreenshot(
  screenshot: string,
  annotations: Annotation[] = [],
  cropRect?: CropRect
): Promise<string> {
  if (!screenshot) {
    return '';
  }

  const img = await loadImage(screenshot);
  const srcX = cropRect ? Math.round(cropRect.x * img.naturalWidth) : 0;
  const srcY = cropRect ? Math.round(cropRect.y * img.naturalHeight) : 0;
  const srcW = cropRect ? Math.max(20, Math.round(cropRect.width * img.naturalWidth)) : img.naturalWidth;
  const srcH = cropRect ? Math.max(20, Math.round(cropRect.height * img.naturalHeight)) : img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = srcW;
  canvas.height = srcH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return screenshot;
  }

  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

  // 1. Apply blur annotations first so vector overlays remain crisp above blurred regions
  for (const ann of annotations) {
    if (ann.type !== 'blur') continue;
    const x = Math.round(ann.coordinates.x * srcW);
    const y = Math.round(ann.coordinates.y * srcH);
    const w = Math.max(4, Math.round((ann.coordinates.width ?? 0.1) * srcW));
    const h = Math.max(4, Math.round((ann.coordinates.height ?? 0.06) * srcH));

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.filter = 'blur(12px)';
    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);
    ctx.filter = 'none';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  const baseStroke = Math.max(3, Math.round(Math.min(srcW, srcH) * 0.0045));

  // 2. Render highlights, arrows, and text callouts
  for (const ann of annotations) {
    if (ann.type === 'highlight') {
      const x = ann.coordinates.x * srcW;
      const y = ann.coordinates.y * srcH;
      const w = (ann.coordinates.width ?? 0.12) * srcW;
      const h = (ann.coordinates.height ?? 0.08) * srcH;

      ctx.save();
      ctx.fillStyle = `${ann.colour}22`;
      ctx.strokeStyle = ann.colour;
      ctx.lineWidth = baseStroke;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (ann.type === 'arrow') {
      const x1 = ann.coordinates.x * srcW;
      const y1 = ann.coordinates.y * srcH;
      const x2 = (ann.coordinates.x2 ?? ann.coordinates.x + 0.1) * srcW;
      const y2 = (ann.coordinates.y2 ?? ann.coordinates.y + 0.1) * srcH;
      drawArrow(ctx, x1, y1, x2, y2, ann.colour, baseStroke * 1.15);
    } else if (ann.type === 'text' && ann.content?.trim()) {
      const x = ann.coordinates.x * srcW;
      const y = ann.coordinates.y * srcH;
      const fontSize = Math.max(15, Math.round(srcW * 0.017));

      ctx.save();
      ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
      const metrics = ctx.measureText(ann.content.trim());
      const padX = fontSize * 0.65;
      const padY = fontSize * 0.4;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;

      ctx.fillStyle = ann.colour;
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 8);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(ann.content.trim(), x + padX, y + boxH / 2 + 1);
      ctx.restore();
    }
  }

  return canvas.toDataURL('image/jpeg', 0.9);
}

export async function renderStepForExport(step: Step): Promise<string | null> {
  if (!step.screenshot) {
    return null;
  }
  if (!step.cropRect && (!step.annotations || step.annotations.length === 0)) {
    return step.screenshot;
  }
  return renderAnnotatedScreenshot(step.screenshot, step.annotations, step.cropRect);
}
