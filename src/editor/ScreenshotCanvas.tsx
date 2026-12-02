import {
  ArrowUpRight,
  Camera,
  Check,
  Crop,
  EyeOff,
  Highlighter,
  MousePointer,
  RotateCcw,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {Button} from '../components/ui/button';
import {Input} from '../components/ui/input';
import {retakeStepScreenshot} from '../services/extensionBridge';
import {isExtensionRuntime} from '../storage/chromeStorage';
import type {Annotation, AnnotationType, CropRect, Step} from '../types/guide';
import {cn} from '../utils/cn';

export type CanvasTool = 'select' | AnnotationType | 'crop';

const ANNOTATION_COLORS = [
  {name: 'Indigo', value: '#4F46E5'},
  {name: 'Crimson', value: '#DC2626'},
  {name: 'Emerald', value: '#16A34A'},
  {name: 'Amber', value: '#D97706'},
  {name: 'Slate', value: '#0F172A'},
];

interface ScreenshotCanvasProps {
  guideId: string;
  step: Step;
  onUpdateStep: (patch: Partial<Step>) => void;
}

interface DragState {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export function ScreenshotCanvas({guideId, step, onUpdateStep}: ScreenshotCanvasProps) {
  const [tool, setTool] = useState<CanvasTool>('select');
  const [colour, setColour] = useState('#4F46E5');
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [pendingCrop, setPendingCrop] = useState<CropRect | null>(null);
  const [textDraft, setTextDraft] = useState<{x: number; y: number; value: string} | null>(null);
  const [retaking, setRetaking] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{width: number; height: number} | null>(null);
  const [movingAnn, setMovingAnn] = useState<{
    id: string;
    startPtX: number;
    startPtY: number;
    origX: number;
    origY: number;
    currentX: number;
    currentY: number;
    width: number;
    height: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inExtension = isExtensionRuntime();

  const annotations = step.annotations || [];
  const activeCrop = step.cropRect;

  useEffect(() => {
    setSelectedAnnId(null);
    setDrag(null);
    setMovingAnn(null);
    setPendingCrop(null);
    setTextDraft(null);
    setNaturalSize(null);
  }, [step.id]);

  useEffect(() => {
    if (!selectedAnnId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      onUpdateStep({annotations: annotations.filter((a) => a.id !== selectedAnnId)});
      setSelectedAnnId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAnnId, annotations, onUpdateStep]);

  const getRelativeCoords = (e: React.MouseEvent): {x: number; y: number} => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return {x: 0, y: 0};
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const beginMoveAnnotation = (e: React.MouseEvent, ann: Annotation) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    setSelectedAnnId(ann.id);
    const pt = getRelativeCoords(e);
    setMovingAnn({
      id: ann.id,
      startPtX: pt.x,
      startPtY: pt.y,
      origX: ann.coordinates.x,
      origY: ann.coordinates.y,
      currentX: ann.coordinates.x,
      currentY: ann.coordinates.y,
      width: ann.coordinates.width ?? 0,
      height: ann.coordinates.height ?? 0,
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!step.screenshot) return;
    if (tool === 'select') {
      setSelectedAnnId(null);
      return;
    }

    const pt = getRelativeCoords(e);
    if (tool === 'text') {
      setTextDraft({x: pt.x, y: pt.y, value: ''});
      return;
    }

    setDrag({startX: pt.x, startY: pt.y, currentX: pt.x, currentY: pt.y});
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (movingAnn) {
      const pt = getRelativeCoords(e);
      const dx = pt.x - movingAnn.startPtX;
      const dy = pt.y - movingAnn.startPtY;
      const maxX = Math.max(0, 1 - movingAnn.width);
      const maxY = Math.max(0, 1 - movingAnn.height);
      const nx = Math.max(0, Math.min(maxX, movingAnn.origX + dx));
      const ny = Math.max(0, Math.min(maxY, movingAnn.origY + dy));
      setMovingAnn((prev) => (prev ? {...prev, currentX: nx, currentY: ny} : null));
      return;
    }
    if (!drag) return;
    const pt = getRelativeCoords(e);
    setDrag((prev) => (prev ? {...prev, currentX: pt.x, currentY: pt.y} : null));
  };

  const handleMouseUp = () => {
    if (movingAnn) {
      if (movingAnn.currentX !== movingAnn.origX || movingAnn.currentY !== movingAnn.origY) {
        onUpdateStep({
          annotations: annotations.map((a) =>
            a.id === movingAnn.id
              ? {...a, coordinates: {...a.coordinates, x: movingAnn.currentX, y: movingAnn.currentY}}
              : a
          ),
        });
      }
      setMovingAnn(null);
      return;
    }
    if (!drag) return;
    const x = Math.min(drag.startX, drag.currentX);
    const y = Math.min(drag.startY, drag.currentY);
    const width = Math.abs(drag.currentX - drag.startX);
    const height = Math.abs(drag.currentY - drag.startY);
    const distance = Math.hypot(drag.currentX - drag.startX, drag.currentY - drag.startY);
    setDrag(null);

    if (tool === 'crop') {
      if (width >= 0.08 && height >= 0.08) {
        setPendingCrop({x, y, width, height});
      }
      return;
    }

    if (tool === 'arrow') {
      if (distance < 0.025) return;
      const newAnn: Annotation = {
        id: crypto.randomUUID(),
        type: 'arrow',
        coordinates: {
          x: drag.startX,
          y: drag.startY,
          x2: drag.currentX,
          y2: drag.currentY,
        },
        colour,
      };
      onUpdateStep({annotations: [...annotations, newAnn]});
      setSelectedAnnId(newAnn.id);
      return;
    }

    if (tool === 'highlight' || tool === 'blur') {
      if (width < 0.02 || height < 0.02) return;
      const newAnn: Annotation = {
        id: crypto.randomUUID(),
        type: tool,
        coordinates: {x, y, width, height},
        colour: tool === 'blur' ? '#0F172A' : colour,
      };
      onUpdateStep({annotations: [...annotations, newAnn]});
      setSelectedAnnId(newAnn.id);
    }
  };

  const commitTextDraft = () => {
    if (!textDraft) return;
    const content = textDraft.value.trim();
    if (content) {
      const newAnn: Annotation = {
        id: crypto.randomUUID(),
        type: 'text',
        coordinates: {x: textDraft.x, y: textDraft.y},
        colour,
        content,
      };
      onUpdateStep({annotations: [...annotations, newAnn]});
      setSelectedAnnId(newAnn.id);
    }
    setTextDraft(null);
    setTool('select');
  };

  const removeAnnotation = (id: string) => {
    onUpdateStep({annotations: annotations.filter((a) => a.id !== id)});
    if (selectedAnnId === id) {
      setSelectedAnnId(null);
    }
  };

  const applyCrop = () => {
    if (!pendingCrop) return;
    const base = activeCrop ?? {x: 0, y: 0, width: 1, height: 1};
    const nextCrop: CropRect = {
      x: base.x + pendingCrop.x * base.width,
      y: base.y + pendingCrop.y * base.height,
      width: pendingCrop.width * base.width,
      height: pendingCrop.height * base.height,
    };

    const px = pendingCrop.x;
    const py = pendingCrop.y;
    const pw = pendingCrop.width;
    const ph = pendingCrop.height;

    const remappedAnnotations = annotations
      .map((ann): Annotation | null => {
        if (ann.type === 'arrow') {
          const nx1 = (ann.coordinates.x - px) / pw;
          const ny1 = (ann.coordinates.y - py) / ph;
          const nx2 = ((ann.coordinates.x2 ?? ann.coordinates.x) - px) / pw;
          const ny2 = ((ann.coordinates.y2 ?? ann.coordinates.y) - py) / ph;
          if (
            Math.max(nx1, nx2) < 0 ||
            Math.min(nx1, nx2) > 1 ||
            Math.max(ny1, ny2) < 0 ||
            Math.min(ny1, ny2) > 1
          ) {
            return null;
          }
          return {
            ...ann,
            coordinates: {
              x: Math.max(0, Math.min(1, nx1)),
              y: Math.max(0, Math.min(1, ny1)),
              x2: Math.max(0, Math.min(1, nx2)),
              y2: Math.max(0, Math.min(1, ny2)),
            },
          };
        }
        if (ann.type === 'text') {
          const nx = (ann.coordinates.x - px) / pw;
          const ny = (ann.coordinates.y - py) / ph;
          if (nx < 0 || nx > 1 || ny < 0 || ny > 1) {
            return null;
          }
          return {
            ...ann,
            coordinates: {x: nx, y: ny},
          };
        }
        const ox = ann.coordinates.x;
        const oy = ann.coordinates.y;
        const ow = ann.coordinates.width ?? 0.1;
        const oh = ann.coordinates.height ?? 0.06;
        const left = Math.max(0, (ox - px) / pw);
        const top = Math.max(0, (oy - py) / ph);
        const right = Math.min(1, (ox + ow - px) / pw);
        const bottom = Math.min(1, (oy + oh - py) / ph);
        if (right - left <= 0.005 || bottom - top <= 0.005) {
          return null;
        }
        return {
          ...ann,
          coordinates: {x: left, y: top, width: right - left, height: bottom - top},
        };
      })
      .filter((a): a is Annotation => a !== null);

    onUpdateStep({cropRect: nextCrop, annotations: remappedAnnotations});
    setPendingCrop(null);
    setSelectedAnnId(null);
    setTool('select');
    toast.success('Screenshot cropped.');
  };

  const resetCrop = () => {
    if (activeCrop && annotations.length > 0) {
      const restoredAnnotations = annotations.map((ann) => {
        if (ann.type === 'arrow') {
          return {
            ...ann,
            coordinates: {
              x: activeCrop.x + ann.coordinates.x * activeCrop.width,
              y: activeCrop.y + ann.coordinates.y * activeCrop.height,
              x2: activeCrop.x + (ann.coordinates.x2 ?? ann.coordinates.x) * activeCrop.width,
              y2: activeCrop.y + (ann.coordinates.y2 ?? ann.coordinates.y) * activeCrop.height,
            },
          };
        }
        if (ann.type === 'text') {
          return {
            ...ann,
            coordinates: {
              x: activeCrop.x + ann.coordinates.x * activeCrop.width,
              y: activeCrop.y + ann.coordinates.y * activeCrop.height,
            },
          };
        }
        return {
          ...ann,
          coordinates: {
            x: activeCrop.x + ann.coordinates.x * activeCrop.width,
            y: activeCrop.y + ann.coordinates.y * activeCrop.height,
            width: (ann.coordinates.width ?? 0.1) * activeCrop.width,
            height: (ann.coordinates.height ?? 0.06) * activeCrop.height,
          },
        };
      });
      onUpdateStep({cropRect: undefined, annotations: restoredAnnotations});
    } else {
      onUpdateStep({cropRect: undefined});
    }
    setPendingCrop(null);
    toast.success('Original screenshot framing restored.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a PNG, JPEG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateStep({
          screenshot: reader.result,
          cropRect: undefined,
          annotations: [],
        });
        toast.success('Screenshot updated.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = async () => {
    setRetaking(true);
    const res = await retakeStepScreenshot(guideId, step.id);
    setRetaking(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Could not capture a new screenshot.');
      return;
    }
    onUpdateStep({screenshot: res.data, cropRect: undefined});
    toast.success('Captured fresh screenshot from active tab.');
  };

  const toolItems: Array<{id: CanvasTool; label: string; icon: typeof MousePointer}> = [
    {id: 'select', label: 'Select', icon: MousePointer},
    {id: 'arrow', label: 'Arrow', icon: ArrowUpRight},
    {id: 'highlight', label: 'Highlight', icon: Highlighter},
    {id: 'blur', label: 'Blur', icon: EyeOff},
    {id: 'text', label: 'Callout', icon: Type},
    {id: 'crop', label: 'Crop', icon: Crop},
  ];

  const renderCroppedImageStyle = (): React.CSSProperties | undefined => {
    if (!activeCrop) return undefined;
    return {
      position: 'absolute',
      left: `${(-activeCrop.x / activeCrop.width) * 100}%`,
      top: `${(-activeCrop.y / activeCrop.height) * 100}%`,
      width: `${(1 / activeCrop.width) * 100}%`,
      height: `${(1 / activeCrop.height) * 100}%`,
      maxWidth: 'none',
    };
  };

  return (
    <div className="space-y-3">
      {/* Annotation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
        <div className="flex items-center gap-1 flex-wrap">
          {toolItems.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                variant={active ? 'default' : 'ghost'}
                size="sm"
                onClick={() => {
                  setTool(item.id);
                  setPendingCrop(null);
                  setTextDraft(null);
                }}
                disabled={!step.screenshot}
                className="h-8 px-2.5 text-xs"
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {/* Color Picker for vector annotations */}
          <div className="flex items-center gap-1 pr-2 border-r border-border">
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={`Use ${c.name} colour`}
                onClick={() => setColour(c.value)}
                className={cn(
                  'h-5 w-5 rounded-full border transition-transform cursor-pointer',
                  colour === c.value ? 'scale-110 ring-2 ring-ring ring-offset-1' : 'border-border'
                )}
                style={{backgroundColor: c.value}}
              />
            ))}
          </div>

          {selectedAnnId ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs text-destructive hover:text-destructive"
              onClick={() => removeAnnotation(selectedAnnId)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Mark
            </Button>
          ) : (
            annotations.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs text-muted-foreground hover:text-destructive"
                onClick={() => {
                  onUpdateStep({annotations: []});
                  setSelectedAnnId(null);
                  toast.success('Cleared annotations from this step.');
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Marks
              </Button>
            )
          )}

          {activeCrop && (
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={resetCrop}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Crop
            </Button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Replace Image
          </Button>
          {inExtension && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={handleRetake}
              disabled={retaking}
            >
              <Camera className="h-3.5 w-3.5" />
              {retaking ? 'Capturing…' : 'Retake'}
            </Button>
          )}
        </div>
      </div>

      {/* Pending Crop Confirmation Bar */}
      {tool === 'crop' && pendingCrop && (
        <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-accent/50 px-3 py-2 text-xs">
          <span className="font-medium text-foreground">
            Crop region selected. Apply to frame this screenshot?
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPendingCrop(null)}>
              Cancel
            </Button>
            <Button size="sm" className="h-7 text-xs" onClick={applyCrop}>
              <Check className="h-3.5 w-3.5" />
              Apply Crop
            </Button>
          </div>
        </div>
      )}

      {/* Screenshot Viewport */}
      {!step.screenshot ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 aspect-[16/9] flex flex-col items-center justify-center p-8 text-center">
          <Camera className="h-8 w-8 text-muted-foreground mb-2.5" />
          <h3 className="text-sm font-semibold text-foreground">No screenshot attached to this step</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            Upload an image from your computer{inExtension ? ' or capture your active browser tab' : ''} to annotate and include it in exports.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Upload Screenshot
            </Button>
            {inExtension && (
              <Button size="sm" onClick={handleRetake} disabled={retaking}>
                <Camera className="h-4 w-4" />
                Capture Active Tab
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={stageRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          className={cn(
            'relative w-full overflow-hidden rounded-xl border border-border bg-slate-950/5 select-none',
            tool !== 'select' && 'cursor-crosshair'
          )}
        >
          <div
            className="relative w-full overflow-hidden"
            style={
              activeCrop
                ? {
                    aspectRatio: `${activeCrop.width * (naturalSize?.width ?? 16)} / ${
                      activeCrop.height * (naturalSize?.height ?? 9)
                    }`,
                  }
                : undefined
            }
          >
            <img
              src={step.screenshot}
              alt={step.instruction}
              draggable={false}
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setNaturalSize({width: img.naturalWidth, height: img.naturalHeight});
                }
              }}
              style={renderCroppedImageStyle()}
              className={cn(
                'block pointer-events-none',
                !activeCrop && 'w-full h-auto'
              )}
            />
          </div>

          {/* Blur & Highlight Layers */}
          {annotations.map((ann) => {
            const isSelected = selectedAnnId === ann.id;
            const posX = movingAnn && movingAnn.id === ann.id ? movingAnn.currentX : ann.coordinates.x;
            const posY = movingAnn && movingAnn.id === ann.id ? movingAnn.currentY : ann.coordinates.y;
            if (ann.type === 'blur') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => beginMoveAnnotation(e, ann)}
                  style={{
                    left: `${posX * 100}%`,
                    top: `${posY * 100}%`,
                    width: `${(ann.coordinates.width ?? 0.1) * 100}%`,
                    height: `${(ann.coordinates.height ?? 0.06) * 100}%`,
                    backdropFilter: 'blur(10px)',
                  }}
                  className={cn(
                    'absolute rounded bg-slate-900/20 border transition-shadow',
                    isSelected ? 'border-primary ring-2 ring-primary/50' : 'border-white/40',
                    tool === 'select' && 'cursor-move'
                  )}
                />
              );
            }
            if (ann.type === 'highlight') {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => beginMoveAnnotation(e, ann)}
                  style={{
                    left: `${posX * 100}%`,
                    top: `${posY * 100}%`,
                    width: `${(ann.coordinates.width ?? 0.12) * 100}%`,
                    height: `${(ann.coordinates.height ?? 0.08) * 100}%`,
                    borderColor: ann.colour,
                    backgroundColor: `${ann.colour}22`,
                  }}
                  className={cn(
                    'absolute rounded-lg border-[3px]',
                    isSelected && 'ring-2 ring-white shadow-md',
                    tool === 'select' && 'cursor-move'
                  )}
                />
              );
            }
            if (ann.type === 'text' && ann.content) {
              return (
                <div
                  key={ann.id}
                  onMouseDown={(e) => beginMoveAnnotation(e, ann)}
                  style={{
                    left: `${posX * 100}%`,
                    top: `${posY * 100}%`,
                    backgroundColor: ann.colour,
                  }}
                  className={cn(
                    'absolute rounded-lg px-2.5 py-1 text-xs font-semibold text-white shadow-md',
                    isSelected && 'ring-2 ring-white',
                    tool === 'select' && 'cursor-move'
                  )}
                >
                  {ann.content}
                </div>
              );
            }
            return null;
          })}

          {/* SVG Vector Arrows */}
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              {ANNOTATION_COLORS.map((c) => (
                <marker
                  key={c.value}
                  id={`arrowhead-${c.value.replace('#', '')}`}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <polygon points="0 0, 6 3, 0 6" fill={c.value} />
                </marker>
              ))}
            </defs>

            {annotations
              .filter((a) => a.type === 'arrow')
              .map((ann) => {
                const x1 = ann.coordinates.x * 1000;
                const y1 = ann.coordinates.y * 1000;
                const x2 = (ann.coordinates.x2 ?? ann.coordinates.x + 0.1) * 1000;
                const y2 = (ann.coordinates.y2 ?? ann.coordinates.y + 0.1) * 1000;
                const markerId = `arrowhead-${ann.colour.replace('#', '')}`;
                return (
                  <line
                    key={ann.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={ann.colour}
                    strokeWidth={selectedAnnId === ann.id ? 7 : 5}
                    strokeLinecap="round"
                    markerEnd={`url(#${markerId})`}
                    className="pointer-events-auto cursor-pointer"
                    onMouseDown={(e) => {
                      if (tool === 'select') {
                        e.stopPropagation();
                        setSelectedAnnId(ann.id);
                      }
                    }}
                  />
                );
              })}

            {drag && tool === 'arrow' && (
              <line
                x1={drag.startX * 1000}
                y1={drag.startY * 1000}
                x2={drag.currentX * 1000}
                y2={drag.currentY * 1000}
                stroke={colour}
                strokeWidth="5"
                strokeLinecap="round"
                markerEnd={`url(#arrowhead-${colour.replace('#', '')})`}
              />
            )}
          </svg>

          {/* Active Drag Preview for Highlight / Blur / Crop */}
          {drag && (tool === 'highlight' || tool === 'blur' || tool === 'crop') && (
            <div
              style={{
                left: `${Math.min(drag.startX, drag.currentX) * 100}%`,
                top: `${Math.min(drag.startY, drag.currentY) * 100}%`,
                width: `${Math.abs(drag.currentX - drag.startX) * 100}%`,
                height: `${Math.abs(drag.currentY - drag.startY) * 100}%`,
                borderColor: tool === 'crop' ? '#ffffff' : tool === 'blur' ? '#64748b' : colour,
                backgroundColor:
                  tool === 'blur'
                    ? 'rgba(15, 23, 42, 0.25)'
                    : tool === 'crop'
                      ? 'rgba(79, 70, 229, 0.15)'
                      : `${colour}22`,
              }}
              className="pointer-events-none absolute rounded border-2 border-dashed"
            />
          )}

          {/* Pending Crop Overlay */}
          {pendingCrop && tool === 'crop' && (
            <div
              style={{
                left: `${pendingCrop.x * 100}%`,
                top: `${pendingCrop.y * 100}%`,
                width: `${pendingCrop.width * 100}%`,
                height: `${pendingCrop.height * 100}%`,
              }}
              className="pointer-events-none absolute border-2 border-primary bg-primary/10 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
            />
          )}

          {/* Inline Text Callout Input */}
          {textDraft && (
            <div
              style={{left: `${textDraft.x * 100}%`, top: `${textDraft.y * 100}%`}}
              className="absolute z-20 flex items-center gap-1 rounded-lg border border-border bg-popover p-1.5 shadow-lg"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <Input
                autoFocus
                value={textDraft.value}
                onChange={(e) => setTextDraft({...textDraft, value: e.target.value})}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTextDraft();
                  if (e.key === 'Escape') setTextDraft(null);
                }}
                placeholder="Callout text…"
                className="h-7 w-44 text-xs"
              />
              <Button size="sm" className="h-7 px-2 text-xs" onClick={commitTextDraft}>
                Add
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
