import {CircleDot, Plus, Search, Upload} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {Toaster, toast} from 'sonner';
import {ChromeInstallModal} from '../components/ChromeInstallModal';
import {ExtensionPopupView} from '../components/ExtensionPopupView';
import {FeedbackModal} from '../components/FeedbackModal';
import {Button} from '../components/ui/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '../components/ui/dialog';
import {Input} from '../components/ui/input';
import {GuideEditor} from '../editor/GuideEditor';
import {useGuides} from '../hooks/useGuides';
import {useRecorderSession} from '../hooks/useRecorderSession';
import {useSettings} from '../hooks/useTheme';
import {importWorkspaceBackup} from '../services/backupService';
import {downloadExtensionZip} from '../services/downloadExtension';
import {startRecording, stopRecording} from '../services/extensionBridge';
import {isExtensionRuntime} from '../storage/chromeStorage';
import {getGuide} from '../storage/db';
import type {Guide} from '../types/guide';
import {GuideGrid} from './GuideGrid';
import {SettingsView} from './SettingsView';
import {Sidebar, type DashboardSection} from './Sidebar';

function parseHashState(): {
  guideId: string | null;
  section: DashboardSection;
  openFeedback: boolean;
} {
  const hash = window.location.hash || '';
  if (hash.startsWith('#guide=')) {
    return {
      guideId: decodeURIComponent(hash.slice('#guide='.length)),
      section: 'all',
      openFeedback: false,
    };
  }
  if (hash === '#settings') {
    return {guideId: null, section: 'settings', openFeedback: false};
  }
  if (hash === '#feedback') {
    return {guideId: null, section: 'all', openFeedback: true};
  }
  return {guideId: null, section: 'all', openFeedback: false};
}

export function DashboardApp() {
  const {settings, updateSettings, toggleTheme} = useSettings();
  const {
    guides,
    loading,
    error,
    refresh,
    createManualGuide,
    persistGuide,
    removeGuide,
    copyGuide,
    toggleFavourite,
    wipeAllGuides,
  } = useGuides();
  const {session, formattedTime} = useRecorderSession();

  const initial = parseHashState();
  const [activeSection, setActiveSection] = useState<DashboardSection>(initial.section);
  const [activeGuideId, setActiveGuideId] = useState<string | null>(initial.guideId);
  const [searchQuery, setSearchQuery] = useState('');
  const [popupPreviewOpen, setPopupPreviewOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(initial.openFeedback);
  const [fallbackGuide, setFallbackGuide] = useState<Guide | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);
  const prevStatusRef = useRef(session.status);
  const inExtension = isExtensionRuntime();

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashState();
      setActiveGuideId(parsed.guideId);
      setFallbackGuide(null);
      if (parsed.openFeedback) {
        setFeedbackOpen(true);
      }
      if (parsed.section === 'settings') {
        setActiveSection('settings');
      } else if (!parsed.guideId && window.location.hash === '') {
        setActiveSection('all');
      }
      void refresh();
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (prevStatusRef.current !== 'idle' && session.status === 'idle') {
      void refresh();
    }
    prevStatusRef.current = session.status;
  }, [session.status, refresh]);

  useEffect(() => {
    if (!activeGuideId) {
      setFallbackGuide(null);
      return;
    }
    const found = guides.find((g) => g.id === activeGuideId);
    if (found) {
      setFallbackGuide(null);
      return;
    }
    let cancelled = false;
    void getGuide(activeGuideId).then((loaded) => {
      if (!cancelled && loaded) {
        setFallbackGuide(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeGuideId, guides]);

  const openGuide = (guideId: string) => {
    setActiveGuideId(guideId);
    window.location.hash = `#guide=${encodeURIComponent(guideId)}`;
  };

  const closeGuide = () => {
    setActiveGuideId(null);
    setFallbackGuide(null);
    window.location.hash = '';
  };

  const handleNewRecording = async () => {
    if (!inExtension) {
      setInstallModalOpen(true);
      return;
    }
    const res = await startRecording();
    if (!res.ok) {
      toast.error(res.error || 'Open an active browser tab first, then start recording.');
      return;
    }
    toast.success('Recording started.');
  };

  const handleCreateManual = async () => {
    const created = await createManualGuide();
    openGuide(created.id);
    toast.success('Created a new guide.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const count = await importWorkspaceBackup(file);
      await refresh();
      toast.success(`Imported ${count} ${count === 1 ? 'guide' : 'guides'}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const filteredGuides = useMemo(() => {
    let base = guides;
    if (activeSection === 'favourites') {
      base = base.filter((g) => g.isFavourite);
    } else if (activeSection === 'recent') {
      const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
      base = base.filter((g) => g.updatedAt >= fourteenDaysAgo);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.website.toLowerCase().includes(q) ||
        g.steps.some((s) => s.instruction.toLowerCase().includes(q))
    );
  }, [guides, activeSection, searchQuery]);

  const activeGuide = activeGuideId
    ? guides.find((g) => g.id === activeGuideId) ?? fallbackGuide
    : null;

  if (activeGuide) {
    return (
      <>
        <GuideEditor
          initialGuide={activeGuide}
          defaultExportFormat={settings.defaultExportFormat}
          theme={settings.theme}
          onToggleTheme={toggleTheme}
          onSaveGuide={persistGuide}
          onBack={closeGuide}
        />
        <Toaster position="bottom-right" richColors />
      </>
    );
  }

  const sectionMeta: Record<DashboardSection, {title: string; subtitle: string}> = {
    all: {
      title: 'All Guides',
      subtitle: 'Your locally stored browser workflows and process guides.',
    },
    recent: {
      title: 'Recent Guides',
      subtitle: 'Guides recorded or updated in the last 14 days.',
    },
    favourites: {
      title: 'Favourites',
      subtitle: 'Starred guides pinned for fast reference.',
    },
    settings: {
      title: 'Settings',
      subtitle: 'Configure recording rules, privacy redaction, appearance, and backups.',
    },
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(s) => {
          setActiveSection(s);
          window.location.hash = s === 'settings' ? '#settings' : '';
        }}
        counts={{
          all: guides.length,
          recent: guides.filter((g) => g.updatedAt >= Date.now() - 14 * 24 * 60 * 60 * 1000).length,
          favourites: guides.filter((g) => g.isFavourite).length,
        }}
        theme={settings.theme}
        onToggleTheme={toggleTheme}
        onOpenPopupPreview={() => setPopupPreviewOpen(true)}
        onOpenInstallHelp={() => setInstallModalOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        isExtension={inExtension}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 shrink-0 border-b border-border px-8 flex items-center justify-between gap-6">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-foreground truncate">
              {sectionMeta[activeSection].title}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeSection !== 'settings' && (
              <div className="relative w-64">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guides or steps…"
                  className="pl-9"
                />
              </div>
            )}

            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />

            <Button variant="outline" onClick={handleCreateManual}>
              <Plus className="h-4 w-4" />
              New Guide
            </Button>

            {session.status !== 'idle' ? (
              <Button
                variant="destructive"
                onClick={async () => {
                  const res = await stopRecording(false);
                  await refresh();
                  if (res.data?.guideId) {
                    openGuide(res.data.guideId);
                  }
                }}
              >
                <span className="h-2 w-2 rounded-full bg-white" />
                Stop Recording ({formattedTime})
              </Button>
            ) : (
              <Button onClick={handleNewRecording}>
                <CircleDot className="h-4 w-4" />
                New Recording
              </Button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto px-8 py-7">
          {error && (
            <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {activeSection === 'settings' ? (
            <SettingsView
              settings={settings}
              onUpdateSettings={updateSettings}
              onWipeAllData={wipeAllGuides}
              onImportComplete={refresh}
              onOpenFeedback={() => setFeedbackOpen(true)}
              guideCount={guides.length}
            />
          ) : (
            <div className="space-y-6 max-w-6xl">
              {!inExtension && (
                <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-foreground">
                    <span className="font-medium">Chrome Extension ready:</span>{' '}
                    <span className="text-muted-foreground">
                      Download and unzip the built extension package, then load that unzipped folder in{' '}
                      <code className="font-mono text-xs bg-secondary px-1.5 py-0.5 rounded">
                        chrome://extensions
                      </code>
                      .
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" onClick={() => setInstallModalOpen(true)}>
                      Setup Guide
                    </Button>
                    <Button
                      size="sm"
                      onClick={async () => {
                        try {
                          await downloadExtensionZip();
                          toast.success(
                            'Downloaded flowcapture-extension.zip — unzip it and select the unzipped folder in chrome://extensions.'
                          );
                        } catch (err) {
                          toast.error(
                            err instanceof Error ? err.message : 'Failed to download extension zip.'
                          );
                        }
                      }}
                    >
                      Download Extension (.zip)
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">
                    {guides.length === 0
                      ? 'Welcome to FlowCapture'
                      : sectionMeta[activeSection].title}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    {sectionMeta[activeSection].subtitle}
                  </p>
                </div>

                {guides.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => importInputRef.current?.click()}
                    className="text-xs text-muted-foreground"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import Backup
                  </Button>
                )}
              </div>

              <GuideGrid
                guides={filteredGuides}
                loading={loading}
                searchQuery={searchQuery}
                emptyTitle={
                  activeSection === 'favourites'
                    ? 'No favourite guides yet'
                    : activeSection === 'recent'
                      ? 'No recent guides'
                      : 'No guides recorded yet'
                }
                emptyDescription={
                  activeSection === 'favourites'
                    ? 'Star any guide card to pin it here for quick access.'
                    : 'Click New Recording with the Chrome extension loaded, or create a manual guide to start documenting.'
                }
                onSelectGuide={openGuide}
                onCreateManual={handleCreateManual}
                onImportBackup={() => importInputRef.current?.click()}
                onDuplicate={async (id) => {
                  await copyGuide(id);
                  toast.success('Guide duplicated.');
                }}
                onToggleFavourite={toggleFavourite}
                onDelete={async (id) => {
                  await removeGuide(id);
                  toast.success('Guide deleted.');
                }}
              />
            </div>
          )}
        </main>
      </div>

      {/* Interactive Popup Preview Modal (for web preview testing) */}
      <Dialog open={popupPreviewOpen} onOpenChange={setPopupPreviewOpen}>
        <DialogContent className="max-w-[420px] p-0 overflow-hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>Extension Popup Preview</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center bg-card/50 p-4">
            <div className="rounded-xl border border-border overflow-hidden shadow-lg bg-background">
              <ExtensionPopupView
                onOpenGuide={(id) => {
                  setPopupPreviewOpen(false);
                  openGuide(id);
                }}
                onOpenSettings={() => {
                  setPopupPreviewOpen(false);
                  setActiveSection('settings');
                  window.location.hash = '#settings';
                }}
                onOpenFeedback={() => {
                  setPopupPreviewOpen(false);
                  setFeedbackOpen(true);
                }}
                onOpenInstallHelp={() => {
                  setPopupPreviewOpen(false);
                  setInstallModalOpen(true);
                }}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ChromeInstallModal
        open={installModalOpen}
        onOpenChange={setInstallModalOpen}
        onCreateManualGuide={handleCreateManual}
      />

      <FeedbackModal
        open={feedbackOpen}
        onOpenChange={(nextOpen) => {
          setFeedbackOpen(nextOpen);
          if (!nextOpen && window.location.hash === '#feedback') {
            window.location.hash = '';
          }
        }}
      />

      <Toaster position="bottom-right" richColors />
    </div>
  );
}
