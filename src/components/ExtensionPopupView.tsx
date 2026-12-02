import {
  ArrowUpRight,
  CircleDot,
  FileText,
  MessageSquarePlus,
  Pause,
  Play,
  Settings,
  Square,
} from 'lucide-react';
import {useState} from 'react';
import {toast} from 'sonner';
import {useGuides} from '../hooks/useGuides';
import {useRecorderSession} from '../hooks/useRecorderSession';
import {
  openExtensionDashboard,
  pauseRecording,
  resumeRecording,
  startRecording,
  stopRecording,
} from '../services/extensionBridge';
import {isExtensionRuntime} from '../storage/chromeStorage';
import {Logo} from './Logo';
import {Button} from './ui/button';

interface ExtensionPopupViewProps {
  onOpenGuide?: (guideId: string) => void;
  onOpenSettings?: () => void;
  onOpenFeedback?: () => void;
  onOpenInstallHelp?: () => void;
  compact?: boolean;
}

export function ExtensionPopupView({
  onOpenGuide,
  onOpenSettings,
  onOpenFeedback,
  onOpenInstallHelp,
}: ExtensionPopupViewProps) {
  const {guides, loading} = useGuides(false);
  const {session, formattedTime} = useRecorderSession();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inExtension = isExtensionRuntime();

  const recentGuides = guides.slice(0, 4);

  const handleStart = async () => {
    if (!inExtension) {
      onOpenInstallHelp?.();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const res = await startRecording();
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not start recording on this tab.');
      return;
    }
    window.close();
  };

  const handlePauseToggle = async () => {
    setBusy(true);
    setErrorMsg(null);
    const res = session.status === 'recording' ? await pauseRecording() : await resumeRecording();
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not update recording state.');
    }
  };

  const handleStop = async () => {
    setBusy(true);
    setErrorMsg(null);
    const res = await stopRecording(true);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Failed to stop recording.');
      return;
    }
    if (inExtension) {
      window.close();
    } else if (res.data?.guideId && onOpenGuide) {
      onOpenGuide(res.data.guideId);
    } else {
      toast.success('Recording saved.');
    }
  };

  const handleOpenDashboard = async () => {
    await openExtensionDashboard();
    if (inExtension) window.close();
  };

  const handleOpenSettings = async () => {
    if (onOpenSettings) {
      onOpenSettings();
      return;
    }
    if (inExtension) {
      await new Promise<void>((resolve) => {
        chrome.runtime.sendMessage({type: 'OPEN_DASHBOARD', section: 'settings'}, () => {
          void chrome.runtime.lastError;
          resolve();
        });
      });
      window.close();
    }
  };

  const handleOpenFeedback = async () => {
    if (onOpenFeedback) {
      onOpenFeedback();
      return;
    }
    if (inExtension) {
      await new Promise<void>((resolve) => {
        chrome.runtime.sendMessage({type: 'OPEN_DASHBOARD', section: 'feedback'}, () => {
          void chrome.runtime.lastError;
          resolve();
        });
      });
      window.close();
    }
  };

  const handleSelectGuide = async (guideId: string) => {
    if (onOpenGuide) {
      onOpenGuide(guideId);
      return;
    }
    await openExtensionDashboard(guideId);
    if (inExtension) window.close();
  };

  return (
    <div className="w-[380px] bg-background text-foreground flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
        <Logo size="sm" />
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleOpenFeedback}
            aria-label="Send Feedback"
            title="Send Feedback"
          >
            <MessageSquarePlus className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleOpenSettings}
            aria-label="Open Settings"
            title="Settings"
          >
            <Settings className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleOpenDashboard}
            className="text-xs text-muted-foreground hover:text-foreground px-2"
          >
            Dashboard
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Recording Controls */}
      <div className="p-4 border-b border-border bg-card/50">
        {session.status === 'idle' ? (
          <div className="space-y-3">
            <Button
              size="lg"
              className="w-full justify-center gap-2 font-medium"
              onClick={handleStart}
              disabled={busy}
            >
              <CircleDot className="h-4 w-4" />
              {inExtension ? 'Start Recording' : 'Start Recording (Extension)'}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              {inExtension
                ? 'Captures clicks, inputs, and screenshots on this tab. Shortcut: Alt+Shift+R'
                : 'Load the unpacked extension in Chrome to capture live browser tabs.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    session.status === 'recording' ? 'bg-destructive' : 'bg-amber-600'
                  }`}
                />
                <span className="text-sm font-medium">
                  {session.status === 'recording' ? 'Recording active' : 'Recording paused'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums font-mono">
                <span>{formattedTime}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {session.stepCount} {session.stepCount === 1 ? 'step' : 'steps'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={handlePauseToggle}
                disabled={busy}
                className="w-full"
              >
                {session.status === 'recording' ? (
                  <>
                    <Pause className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Resume
                  </>
                )}
              </Button>
              <Button
                variant="destructive"
                onClick={handleStop}
                disabled={busy}
                className="w-full"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </Button>
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="mt-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Recent Recordings */}
      <div className="p-4 flex-1">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold text-muted-foreground">Recent Recordings</h2>
          {guides.length > 0 && (
            <button
              type="button"
              onClick={handleOpenDashboard}
              className="text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              View all ({guides.length})
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg border border-border bg-card animate-pulse" />
            ))}
          </div>
        ) : recentGuides.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
            <FileText className="h-5 w-5 text-muted-foreground mx-auto mb-1.5" />
            <p className="text-xs font-medium text-foreground">No recordings yet</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Start a recording on any browser tab to create your first guide.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {recentGuides.map((guide) => (
              <button
                key={guide.id}
                type="button"
                onClick={() => handleSelectGuide(guide.id)}
                className="w-full text-left rounded-lg border border-border bg-background hover:bg-card px-3 py-2.5 transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{guide.title}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5 tabular-nums">
                    <span className="truncate max-w-[140px]">{guide.website}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {guide.steps.length} {guide.steps.length === 1 ? 'step' : 'steps'}
                    </span>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
