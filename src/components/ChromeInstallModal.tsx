import {Chrome, Download, FolderOpen, Keyboard, ShieldCheck} from 'lucide-react';
import {Button} from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface ChromeInstallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateManualGuide?: () => void;
}

export function ChromeInstallModal({
  open,
  onOpenChange,
  onCreateManualGuide,
}: ChromeInstallModalProps) {
  const handleDownloadExtension = async () => {
    try {
      const res = await fetch('./flowcapture-extension.zip');
      if (!res.ok) throw new Error('Extension archive is not ready yet.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'flowcapture-extension.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = './flowcapture-extension.zip';
      a.download = 'flowcapture-extension.zip';
      a.click();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Chrome className="h-5 w-5 text-primary" />
            Install FlowCapture in Google Chrome
          </DialogTitle>
          <DialogDescription>
            Live tab recording and screenshot capture run inside Chrome. Download the ready-to-load extension package or build from source.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-lg border border-primary/30 bg-accent/40 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-semibold text-foreground">
                1. Download built extension package
              </div>
              <p className="text-xs text-muted-foreground">
                Includes compiled <code className="font-mono">manifest.json</code>,{' '}
                <code className="font-mono">popup.html</code>,{' '}
                <code className="font-mono">background.js</code>, and{' '}
                <code className="font-mono">content.js</code>. Unzip after downloading.
              </p>
            </div>
            <Button onClick={handleDownloadExtension} className="shrink-0">
              <Download className="h-4 w-4" />
              Download .zip
            </Button>
          </div>

          <div className="rounded-lg border border-border bg-card p-3.5 space-y-1.5">
            <div className="font-medium text-foreground flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 text-primary" />
              2. Load the unzipped folder in chrome://extensions
            </div>
            <p className="text-xs text-muted-foreground">
              Open <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">chrome://extensions</code>, enable <strong>Developer mode</strong> (top-right), click <strong>Load unpacked</strong>, and select the unzipped folder (or <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">dist/</code> if building locally with <code className="font-mono">npm run build</code> — do not load <code className="font-mono">public/</code> directly).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-card p-3 space-y-1">
              <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5 text-primary" />
                Quick Shortcut
              </div>
              <p className="text-xs text-muted-foreground">
                Press <code className="font-mono">Alt+Shift+R</code> to start or stop recording on any standard web page.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3 space-y-1">
              <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Private & Local
              </div>
              <p className="text-xs text-muted-foreground">
                All screenshots and guides stay inside local IndexedDB storage with zero external uploads.
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          {onCreateManualGuide && (
            <Button
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onCreateManualGuide();
              }}
            >
              Create Manual Guide Here
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
