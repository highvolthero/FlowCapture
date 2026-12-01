import {
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import {useState} from 'react';
import {Button} from '../components/ui/button';
import type {Step} from '../types/guide';
import {cn} from '../utils/cn';

interface StepListPanelProps {
  steps: Step[];
  selectedStepId: string | null;
  onSelectStep: (stepId: string) => void;
  onReorderSteps: (fromIndex: number, toIndex: number) => void;
  onAddStep: () => void;
  onDuplicateStep: (stepId: string) => void;
  onDeleteStep: (stepId: string) => void;
}

export function StepListPanel({
  steps,
  selectedStepId,
  onSelectStep,
  onReorderSteps,
  onAddStep,
  onDuplicateStep,
  onDeleteStep,
}: StepListPanelProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  return (
    <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Steps</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={onAddStep} className="h-8 text-xs">
          <Plus className="h-3.5 w-3.5" />
          Add Step
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {steps.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center mt-4">
            <p className="text-xs text-muted-foreground">
              No steps in this guide yet. Add a manual step to begin.
            </p>
          </div>
        ) : (
          steps.map((step, index) => {
            const isSelected = step.id === selectedStepId;
            const isDropTarget = dragOverIndex === index && draggedIndex !== index;

            return (
              <div
                key={step.id}
                draggable
                onDragStart={() => setDraggedIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverIndex !== index) setDragOverIndex(index);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === index) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedIndex !== null && draggedIndex !== index) {
                    onReorderSteps(draggedIndex, index);
                  }
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDragOverIndex(null);
                }}
                onClick={() => onSelectStep(step.id)}
                className={cn(
                  'group relative rounded-lg border p-2.5 transition-colors cursor-pointer select-none',
                  isSelected
                    ? 'border-primary bg-background'
                    : 'border-border bg-background/60 hover:bg-background',
                  isDropTarget && 'ring-2 ring-primary/50',
                  draggedIndex === index && 'opacity-50'
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="flex flex-col items-center gap-1 pt-0.5 text-muted-foreground">
                    <GripVertical className="h-3.5 w-3.5 cursor-grab" />
                    <span className="font-mono text-[11px] font-semibold tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="aspect-[16/9] w-full rounded border border-border bg-card overflow-hidden flex items-center justify-center">
                      {step.screenshot ? (
                        <img
                          src={step.screenshot}
                          alt={`Step ${index + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-muted-foreground/60" />
                      )}
                    </div>
                    <p className="text-xs font-medium text-foreground line-clamp-2 leading-snug">
                      {step.instruction}
                    </p>
                  </div>
                </div>

                {/* Hover & keyboard-accessible controls */}
                <div
                  className="absolute right-1.5 top-1.5 hidden group-hover:flex group-focus-within:flex items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 shadow-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label="Move step up"
                    title="Move up"
                    disabled={index === 0}
                    onClick={() => onReorderSteps(index, index - 1)}
                    className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                  >
                    <ChevronUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move step down"
                    title="Move down"
                    disabled={index === steps.length - 1}
                    onClick={() => onReorderSteps(index, index + 1)}
                    className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                  >
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Duplicate step"
                    title="Duplicate step"
                    onClick={() => onDuplicateStep(step.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete step"
                    title="Delete step"
                    onClick={() => onDeleteStep(step.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
