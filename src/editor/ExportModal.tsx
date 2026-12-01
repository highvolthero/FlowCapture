import {Check, Copy, Download, FileCode2, FileText, FileType} from 'lucide-react';
import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import {Button} from '../components/ui/button';
import {Checkbox} from '../components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {exportGuideToHtml} from '../services/exportHtml';
import {buildMarkdownContent, exportGuideToMarkdown} from '../services/exportMarkdown';
import {exportGuideToPdf} from '../services/exportPdf';
import type {ExportFormat, Guide} from '../types/guide';
import {cn} from '../utils/cn';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guide: Guide;
  initialFormat: ExportFormat;
}

export function ExportModal({open, onOpenChange, guide, initialFormat}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bundleMdImages, setBundleMdImages] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      setScope('all');
      setSelectedIds(new Set(guide.steps.map((s) => s.id)));
      setCopiedMd(false);
    }
  }, [open, initialFormat, guide.steps]);

  const toggleStep = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const chosenSteps =
    scope === 'all' ? guide.steps : guide.steps.filter((s) => selectedIds.has(s.id));

  const handleCopyMarkdown = async () => {
    if (chosenSteps.length === 0) {
      toast.error('Select at least one step to copy.');
      return;
    }
    try {
      const sorted = chosenSteps.slice().sort((a, b) => a.order - b.order);
      const {markdown} = await buildMarkdownContent(guide, sorted, 'clipboard');
      await navigator.clipboard.writeText(markdown);
      setCopiedMd(true);
      toast.success('Markdown copied to clipboard.');
      window.setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      toast.error('Could not access clipboard. Use Export MARKDOWN instead.');
    }
  };

  const handleExport = async () => {
    if (chosenSteps.length === 0) {
      toast.error('Select at least one step to export.');
      return;
    }

    setExporting(true);
    try {
      if (format === 'pdf') {
        await exportGuideToPdf(guide, chosenSteps);
      } else if (format === 'html') {
        await exportGuideToHtml(guide, chosenSteps);
      } else {
        await exportGuideToMarkdown(guide, chosenSteps, bundleMdImages);
      }
      toast.success(`Exported guide as ${format.toUpperCase()}.`);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const formats: Array<{id: ExportFormat; label: string; desc: string; icon: typeof FileText}> = [
    {id: 'pdf', label: 'PDF', desc: 'Print-ready document with page numbers', icon: FileType},
    {id: 'html', label: 'HTML', desc: 'Self-contained webpage with embedded images', icon: FileCode2},
    {id: 'markdown', label: 'Markdown', desc: 'Docs format with step image bundle', icon: FileText},
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Export Guide</DialogTitle>
          <DialogDescription>
            Choose an export format and whether to include the complete guide or specific steps.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            {formats.map((item) => {
              const Icon = item.icon;
              const active = format === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-accent/60 text-foreground'
                      : 'border-border bg-background hover:bg-card text-muted-foreground'
                  )}
                >
                  <Icon className={cn('h-4 w-4 mb-1.5', active && 'text-primary')} />
                  <div className="text-sm font-semibold text-foreground">{item.label}</div>
                  <div className="text-[11px] leading-snug text-muted-foreground mt-0.5">
                    {item.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {format === 'markdown' && guide.steps.some((s) => Boolean(s.screenshot)) && (
            <label className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 text-xs cursor-pointer">
              <Checkbox
                checked={bundleMdImages}
                onCheckedChange={(v) => setBundleMdImages(Boolean(v))}
              />
              <span>Bundle screenshots as local image files inside a ZIP archive</span>
            </label>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Steps to export</span>
              <div className="flex items-center gap-1 rounded-lg bg-secondary p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    scope === 'all'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  All ({guide.steps.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('selected')}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    scope === 'selected'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Select steps
                </button>
              </div>
            </div>

            {scope === 'selected' && (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                {guide.steps.map((step, index) => (
                  <label
                    key={step.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-card cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedIds.has(step.id)}
                      onCheckedChange={() => toggleStep(step.id)}
                    />
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-foreground">{step.instruction}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {format === 'markdown' && (
            <Button
              variant="outline"
              onClick={handleCopyMarkdown}
              disabled={exporting || chosenSteps.length === 0}
            >
              {copiedMd ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedMd ? 'Copied' : 'Copy Markdown'}
            </Button>
          )}
          <Button onClick={handleExport} disabled={exporting || chosenSteps.length === 0}>
            <Download className="h-4 w-4" />
            {exporting ? 'Generating…' : `Export ${format.toUpperCase()}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
