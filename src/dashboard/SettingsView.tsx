import {Download, MessageSquarePlus, Shield, Trash2, Upload} from 'lucide-react';
import {useRef, useState} from 'react';
import {toast} from 'sonner';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {Button} from '../components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {Switch} from '../components/ui/switch';
import {exportWorkspaceBackup, importWorkspaceBackup} from '../services/backupService';
import type {ExportFormat} from '../types/guide';
import type {AppSettings} from '../types/settings';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onWipeAllData: () => Promise<void>;
  onImportComplete: () => Promise<void>;
  onOpenFeedback: () => void;
  guideCount: number;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onWipeAllData,
  onImportComplete,
  onOpenFeedback,
  guideCount,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const count = await importWorkspaceBackup(file);
      await onImportComplete();
      toast.success(`Imported ${count} ${count === 1 ? 'guide' : 'guides'} into local storage.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to import backup.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportBackup = async () => {
    await exportWorkspaceBackup();
    toast.success('Backup JSON downloaded.');
  };

  return (
    <div className="max-w-3xl space-y-8">
      {/* Recording Preferences */}
      <section className="rounded-xl border border-border bg-background divide-y divide-border">
        <div className="p-5">
          <h2 className="text-base font-semibold text-foreground">Recording & Capture</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Control how FlowCapture detects actions and captures tab screenshots.
          </p>
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Capture scroll interactions</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Log meaningful page scrolls (over 220px) as workflow steps.
            </div>
          </div>
          <Switch
            checked={settings.captureScrolls}
            onCheckedChange={(checked) => onUpdateSettings({captureScrolls: checked})}
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Group related actions</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Merge consecutive typing in the same field and repeated scroll bursts into single steps.
            </div>
          </div>
          <Switch
            checked={settings.groupRelatedActions}
            onCheckedChange={(checked) => onUpdateSettings({groupRelatedActions: checked})}
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Smart screenshot deduplication</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Reuse recent frames during rapid micro-interactions to keep guides lightweight.
            </div>
          </div>
          <Switch
            checked={settings.deduplicateScreenshots}
            onCheckedChange={(checked) => onUpdateSettings({deduplicateScreenshots: checked})}
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Screenshot quality</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Balance image sharpness against local IndexedDB storage size.
            </div>
          </div>
          <div className="w-40">
            <Select
              value={String(settings.screenshotQuality)}
              onValueChange={(val) => onUpdateSettings({screenshotQuality: Number(val)})}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.65">Compact (65%)</SelectItem>
                <SelectItem value="0.75">Balanced (75%)</SelectItem>
                <SelectItem value="0.9">Crisp (90%)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Privacy & Redaction */}
      <section className="rounded-xl border border-border bg-background divide-y divide-border">
        <div className="p-5 flex items-start gap-3">
          <Shield className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-foreground">Privacy & Redaction</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Recordings never leave your device. Password and payment fields are never logged.
            </p>
          </div>
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Auto-redact sensitive fields</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Automatically strip password, credit card, CVV, SSN, and API token values from instructions.
            </div>
          </div>
          <Switch
            checked={settings.autoRedactSensitive}
            onCheckedChange={(checked) => onUpdateSettings({autoRedactSensitive: checked})}
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Auto-blur sensitive inputs in screenshots</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Automatically place an editable blur mask over detected sensitive inputs during capture.
            </div>
          </div>
          <Switch
            checked={settings.autoBlurSensitiveFields}
            onCheckedChange={(checked) => onUpdateSettings({autoBlurSensitiveFields: checked})}
          />
        </div>
      </section>

      {/* Appearance & Export */}
      <section className="rounded-xl border border-border bg-background divide-y divide-border">
        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Dark mode</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Switch the FlowCapture dashboard and guide editor between light and dark surfaces.
            </div>
          </div>
          <Switch
            checked={settings.theme === 'dark'}
            onCheckedChange={(checked) => onUpdateSettings({theme: checked ? 'dark' : 'light'})}
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-foreground">Default export format</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Pre-selected format when opening the export dialog.
            </div>
          </div>
          <div className="w-40">
            <Select
              value={settings.defaultExportFormat}
              onValueChange={(val) => onUpdateSettings({defaultExportFormat: val as ExportFormat})}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">PDF Document</SelectItem>
                <SelectItem value="html">Self-Contained HTML</SelectItem>
                <SelectItem value="markdown">Markdown</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Local Data & Backups */}
      <section className="rounded-xl border border-border bg-background divide-y divide-border">
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Local Backups & Storage</h2>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              Currently storing {guideCount} {guideCount === 1 ? 'guide' : 'guides'} in local IndexedDB.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImport}
            />
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Import JSON
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportBackup} disabled={guideCount === 0}>
              <Download className="h-4 w-4" />
              Export Backup
            </Button>
          </div>
        </div>

        <div className="p-5 flex items-center justify-between gap-6">
          <div>
            <div className="text-sm font-medium text-destructive">Delete all stored data</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              Permanently erase all recorded guides, screenshots, and annotations from this browser.
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            disabled={guideCount === 0}
            onClick={() => setConfirmWipeOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete All Data
          </Button>
        </div>
      </section>

      {/* Feedback */}
      <section className="rounded-xl border border-border bg-background">
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Feedback</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Share a bug report, site issue, or feature idea anonymously. No account, email, guides, or screenshots are ever included.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onOpenFeedback}>
            <MessageSquarePlus className="h-4 w-4" />
            Send Anonymous Feedback
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmWipeOpen}
        onOpenChange={setConfirmWipeOpen}
        title="Delete all local guides?"
        description="This will permanently erase every guide, screenshot, and annotation stored in IndexedDB. This action cannot be undone."
        confirmLabel="Erase Everything"
        destructive
        onConfirm={async () => {
          await onWipeAllData();
          toast.success('All local FlowCapture data deleted.');
        }}
      />
    </div>
  );
}
