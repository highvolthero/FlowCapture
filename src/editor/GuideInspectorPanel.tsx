import {Download, ExternalLink, FileCode2, FileText, FileType, ShieldAlert} from 'lucide-react';
import {Button} from '../components/ui/button';
import {Input} from '../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {Textarea} from '../components/ui/textarea';
import type {ActionType, ExportFormat, Guide, Step} from '../types/guide';
import {sanitizeExternalUrl} from '../utils/url';

interface GuideInspectorPanelProps {
  guide: Guide;
  selectedStep: Step | null;
  onUpdateGuide: (patch: Partial<Guide>) => void;
  onUpdateStep: (stepId: string, patch: Partial<Step>) => void;
  onOpenExport: (format: ExportFormat) => void;
}

const ACTION_OPTIONS: Array<{value: ActionType; label: string}> = [
  {value: 'click', label: 'Click'},
  {value: 'input', label: 'Text Input'},
  {value: 'select', label: 'Dropdown Selection'},
  {value: 'checkbox', label: 'Checkbox'},
  {value: 'radio', label: 'Radio Button'},
  {value: 'submit', label: 'Form Submit'},
  {value: 'navigate', label: 'Navigation'},
  {value: 'scroll', label: 'Scroll'},
  {value: 'manual', label: 'Manual Step'},
];

export function GuideInspectorPanel({
  guide,
  selectedStep,
  onUpdateGuide,
  onUpdateStep,
  onOpenExport,
}: GuideInspectorPanelProps) {
  const safeStepUrl = selectedStep ? sanitizeExternalUrl(selectedStep.url) : null;

  return (
    <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col h-full overflow-y-auto">
      {/* Guide Metadata */}
      <div className="p-4 border-b border-border space-y-3.5">
        <h2 className="text-xs font-semibold text-muted-foreground">Guide Details</h2>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground" htmlFor="guide-title-input">
            Title
          </label>
          <Input
            id="guide-title-input"
            value={guide.title}
            onChange={(e) => onUpdateGuide({title: e.target.value})}
            placeholder="Guide title"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground" htmlFor="guide-desc-input">
            Description
          </label>
          <Textarea
            id="guide-desc-input"
            value={guide.description}
            onChange={(e) => onUpdateGuide({description: e.target.value})}
            placeholder="Summarize the goal of this workflow…"
            className="min-h-[68px]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground" htmlFor="guide-site-input">
            Website
          </label>
          <Input
            id="guide-site-input"
            value={guide.website}
            onChange={(e) => onUpdateGuide({website: e.target.value})}
            placeholder="app.example.com"
          />
        </div>
      </div>

      {/* Selected Step Settings */}
      <div className="p-4 border-b border-border space-y-3.5">
        <h2 className="text-xs font-semibold text-muted-foreground">Step Settings</h2>

        {selectedStep ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Action Type</label>
              <Select
                value={selectedStep.actionType}
                onValueChange={(val) =>
                  onUpdateStep(selectedStep.id, {actionType: val as ActionType})
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedStep.elementLabel && (
              <div className="space-y-1">
                <div className="text-xs font-medium text-foreground">Target Element</div>
                <div className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground truncate">
                    {selectedStep.elementLabel}
                  </div>
                  {selectedStep.elementSelector && (
                    <div className="font-mono text-[11px] truncate mt-0.5">
                      {selectedStep.elementSelector}
                    </div>
                  )}
                </div>
              </div>
            )}

            {safeStepUrl && (
              <div className="space-y-1">
                <div className="text-xs font-medium text-foreground">Captured URL</div>
                <a
                  href={safeStepUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span className="truncate">{safeStepUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            )}

            {selectedStep.sensitiveDataRedacted && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Sensitive field input was automatically redacted during capture.</span>
              </div>
            )}

            <div className="text-[11px] text-muted-foreground tabular-nums">
              Recorded {new Date(selectedStep.timestamp).toLocaleString()}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Select a step to inspect its properties.</p>
        )}
      </div>

      {/* Export Options */}
      <div className="p-4 space-y-2.5 mt-auto">
        <h2 className="text-xs font-semibold text-muted-foreground">Export Guide</h2>
        <div className="grid grid-cols-1 gap-2">
          <Button
            variant="default"
            size="sm"
            className="w-full justify-start"
            onClick={() => onOpenExport('pdf')}
          >
            <FileType className="h-4 w-4" />
            Export as PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => onOpenExport('html')}
          >
            <FileCode2 className="h-4 w-4" />
            Export as HTML
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => onOpenExport('markdown')}
          >
            <FileText className="h-4 w-4" />
            Export as Markdown
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-xs text-muted-foreground"
            onClick={() => onOpenExport('pdf')}
          >
            <Download className="h-3.5 w-3.5" />
            Choose specific steps to export…
          </Button>
        </div>
      </div>
    </aside>
  );
}
