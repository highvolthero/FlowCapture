import {ArrowLeft, Download, Moon, Plus, Redo2, Star, Sun, Undo2} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {Button} from '../components/ui/button';
import {Input} from '../components/ui/input';
import {Textarea} from '../components/ui/textarea';
import {useUndoRedo} from '../hooks/useUndoRedo';
import type {ExportFormat, Guide, Step} from '../types/guide';
import type {ThemeMode} from '../types/settings';
import {cn} from '../utils/cn';
import {ExportModal} from './ExportModal';
import {GuideInspectorPanel} from './GuideInspectorPanel';
import {ScreenshotCanvas} from './ScreenshotCanvas';
import {StepListPanel} from './StepListPanel';

interface GuideEditorProps {
  initialGuide: Guide;
  defaultExportFormat: ExportFormat;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSaveGuide: (guide: Guide) => Promise<Guide>;
  onBack: () => void;
}

export function GuideEditor({
  initialGuide,
  defaultExportFormat,
  theme,
  onToggleTheme,
  onSaveGuide,
  onBack,
}: GuideEditorProps) {
  const {state: guide, set: setGuide, reset, undo, redo, canUndo, canRedo} = useUndoRedo<Guide>(
    initialGuide
  );
  const [selectedStepId, setSelectedStepId] = useState<string | null>(
    initialGuide.steps[0]?.id ?? null
  );
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(defaultExportFormat);
  const [saving, setSaving] = useState(false);
  const lastSavedRef = useRef<Guide>(initialGuide);

  // Sync when switching to a different guide
  useEffect(() => {
    reset(initialGuide);
    lastSavedRef.current = initialGuide;
    setSelectedStepId(initialGuide.steps[0]?.id ?? null);
  }, [initialGuide.id, reset]);

  // Debounced autosave to IndexedDB only when guide actually changed
  useEffect(() => {
    if (guide === lastSavedRef.current) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setSaving(true);
      await onSaveGuide(guide);
      lastSavedRef.current = guide;
      setSaving(false);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [guide, onSaveGuide]);

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTextInput) return;

      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.metaKey || e.ctrlKey) && key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const selectedStep = guide.steps.find((s) => s.id === selectedStepId) ?? guide.steps[0] ?? null;

  const updateGuideMeta = (patch: Partial<Guide>) => {
    setGuide((prev) => ({...prev, ...patch}));
  };

  const updateStep = (stepId: string, patch: Partial<Step>) => {
    setGuide((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === stepId ? {...s, ...patch} : s)),
    }));
  };

  const handleAddManualStep = () => {
    const newStep: Step = {
      id: crypto.randomUUID(),
      guideId: guide.id,
      order: guide.steps.length + 1,
      actionType: 'manual',
      instruction: 'Describe this step.',
      notes: '',
      url: '',
      pageTitle: '',
      timestamp: Date.now(),
      elementLabel: 'Manual Step',
      elementType: 'manual',
      annotations: [],
      sensitiveDataRedacted: false,
    };
    setGuide((prev) => ({
      ...prev,
      steps: [...prev.steps, newStep],
    }));
    setSelectedStepId(newStep.id);
  };

  const handleDuplicateStep = (stepId: string) => {
    const idx = guide.steps.findIndex((s) => s.id === stepId);
    if (idx === -1) return;
    const source = guide.steps[idx];
    const cloned: Step = {
      ...source,
      id: crypto.randomUUID(),
      annotations: (source.annotations || []).map((a) => ({...a, id: crypto.randomUUID()})),
    };
    const nextSteps = [...guide.steps];
    nextSteps.splice(idx + 1, 0, cloned);
    setGuide((prev) => ({
      ...prev,
      steps: nextSteps.map((s, i) => ({...s, order: i + 1})),
    }));
    setSelectedStepId(cloned.id);
    toast.success('Step duplicated.');
  };

  const handleDeleteStep = (stepId: string) => {
    const deletedIndex = guide.steps.findIndex((s) => s.id === stepId);
    const nextSteps = guide.steps
      .filter((s) => s.id !== stepId)
      .map((s, i) => ({...s, order: i + 1}));
    setGuide((prev) => ({...prev, steps: nextSteps}));
    if (selectedStepId === stepId) {
      const fallbackIdx = deletedIndex >= 0 ? Math.min(deletedIndex, nextSteps.length - 1) : 0;
      setSelectedStepId(nextSteps[fallbackIdx]?.id ?? null);
    }
    toast.success('Step deleted.');
  };

  const handleReorderSteps = (fromIndex: number, toIndex: number) => {
    const next = [...guide.steps];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setGuide((prev) => ({
      ...prev,
      steps: next.map((s, i) => ({...s, order: i + 1})),
    }));
  };

  const flushUnsaved = async () => {
    if (guide !== lastSavedRef.current) {
      setSaving(true);
      await onSaveGuide(guide);
      lastSavedRef.current = guide;
      setSaving(false);
    }
  };

  const handleBack = async () => {
    await flushUnsaved();
    onBack();
  };

  const openExport = (format: ExportFormat) => {
    void flushUnsaved();
    setExportFormat(format);
    setExportOpen(true);
  };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      {/* Top Editor Header */}
      <header className="h-14 shrink-0 border-b border-border bg-background px-4 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="sm" onClick={handleBack} className="gap-1.5">
            <ArrowLeft className="h-4 w-4" />
            All Guides
          </Button>
          <span className="h-4 w-px bg-border" aria-hidden="true" />
          <h1 className="text-sm font-semibold text-foreground truncate max-w-md">
            {guide.title || 'Untitled Workflow Guide'}
          </h1>
          <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
            {saving ? 'Saving…' : 'Saved locally'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 border-r border-border pr-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={undo}
              disabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={redo}
              disabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="h-4 w-4" />
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => updateGuideMeta({isFavourite: !guide.isFavourite})}
            aria-label={guide.isFavourite ? 'Unfavourite guide' : 'Favourite guide'}
          >
            <Star
              className={cn(
                'h-4 w-4',
                guide.isFavourite ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground'
              )}
            />
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <Button size="sm" onClick={() => openExport(defaultExportFormat)}>
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </header>

      {/* 3-Pane Editor Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <StepListPanel
          steps={guide.steps}
          selectedStepId={selectedStep?.id ?? null}
          onSelectStep={setSelectedStepId}
          onReorderSteps={handleReorderSteps}
          onAddStep={handleAddManualStep}
          onDuplicateStep={handleDuplicateStep}
          onDeleteStep={handleDeleteStep}
        />

        {/* Center Main Canvas */}
        <main className="flex-1 overflow-y-auto bg-background p-6">
          {selectedStep ? (
            <div className="max-w-4xl mx-auto space-y-5">
              <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground tabular-nums font-mono">
                    {guide.steps.findIndex((s) => s.id === selectedStep.id) + 1}
                  </span>
                  <Input
                    value={selectedStep.instruction}
                    onChange={(e) => updateStep(selectedStep.id, {instruction: e.target.value})}
                    placeholder="Write step instruction…"
                    className="text-base font-medium bg-background h-10"
                  />
                </div>

                <Textarea
                  value={selectedStep.notes || ''}
                  onChange={(e) => updateStep(selectedStep.id, {notes: e.target.value})}
                  placeholder="Add an optional tip, warning, or context note for this step…"
                  className="min-h-[56px] bg-background text-sm"
                />
              </div>

              <ScreenshotCanvas
                guideId={guide.id}
                step={selectedStep}
                onUpdateStep={(patch) => updateStep(selectedStep.id, patch)}
              />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
              <h3 className="text-base font-semibold text-foreground">This guide has no steps yet</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Add a manual step and upload a screenshot, or record a browser workflow with the FlowCapture extension.
              </p>
              <Button className="mt-4" onClick={handleAddManualStep}>
                <Plus className="h-4 w-4" />
                Add First Step
              </Button>
            </div>
          )}
        </main>

        <GuideInspectorPanel
          guide={guide}
          selectedStep={selectedStep}
          onUpdateGuide={updateGuideMeta}
          onUpdateStep={updateStep}
          onOpenExport={openExport}
        />
      </div>

      <ExportModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        guide={guide}
        initialFormat={exportFormat}
      />
    </div>
  );
}
