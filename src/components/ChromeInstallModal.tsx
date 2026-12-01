import {Chrome, FolderOpen, Keyboard, ShieldCheck} from 'lucide-react';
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Chrome className="h-5 w-5 text-primary" />
            Load FlowCapture in Google Chrome
          </DialogTitle>
          <DialogDescription>
            Live tab recording and screenshot capture use Chrome Manifest V3 APIs. Follow these steps to load the unpacked extension locally.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-lg border border-border bg-card p-3.5 space-y-2">
            <div className="font-medium text-foreground">1. Build the extension package</div>
            <p className="text-xs text-muted-foreground">
              Run <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">npm run build</code> in the project root to compile <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">manifest.json</code>, <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">background.js</code>, <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">content.js</code>, popup, and dashboard into <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">dist/</code>.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-card p-3.5 space-y-2">
            <div className="font-medium text-foreground flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 text-primary" />
              2. Load unpacked in chrome://extensions
            </div>
            <p className="text-xs text-muted-foreground">
              Open <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">chrome://extensions</code> in Chrome, enable <strong>Developer mode</strong> in the top-right corner, click <strong>Load unpacked</strong>, and select the generated <code className="font-mono bg-secondary px-1.5 py-0.5 rounded">dist/</code> folder.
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
          <Button onClick={() => onOpenChange(false)}>Got it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
