import {
  Clock,
  FolderOpen,
  MessageSquarePlus,
  Moon,
  PanelTop,
  Settings,
  Star,
  Sun,
} from 'lucide-react';
import {Logo} from '../components/Logo';
import {Button} from '../components/ui/button';
import type {ThemeMode} from '../types/settings';
import {cn} from '../utils/cn';

export type DashboardSection = 'all' | 'recent' | 'favourites' | 'settings';

interface SidebarProps {
  activeSection: DashboardSection;
  onSelectSection: (section: DashboardSection) => void;
  counts: {
    all: number;
    recent: number;
    favourites: number;
  };
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenPopupPreview: () => void;
  onOpenInstallHelp: () => void;
  onOpenFeedback: () => void;
  isExtension: boolean;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  counts,
  theme,
  onToggleTheme,
  onOpenPopupPreview,
  onOpenInstallHelp,
  onOpenFeedback,
  isExtension,
}: SidebarProps) {
  const navItems: Array<{
    id: DashboardSection;
    label: string;
    icon: typeof FolderOpen;
    count?: number;
  }> = [
    {id: 'all', label: 'All Guides', icon: FolderOpen, count: counts.all},
    {id: 'recent', label: 'Recent', icon: Clock, count: counts.recent},
    {id: 'favourites', label: 'Favourites', icon: Star, count: counts.favourites},
    {id: 'settings', label: 'Settings', icon: Settings},
  ];

  return (
    <aside className="w-64 shrink-0 border-r border-border bg-card flex flex-col justify-between min-h-screen">
      <div className="p-4 space-y-6">
        <div className="px-2 pt-1">
          <Logo />
        </div>

        <nav className="space-y-1" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="text-xs tabular-nums text-muted-foreground font-mono">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-border space-y-2">
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={onOpenFeedback}
        >
          <MessageSquarePlus className="h-4 w-4 text-primary" />
          Send Feedback
        </Button>

        {!isExtension && (
          <>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
              onClick={onOpenPopupPreview}
            >
              <PanelTop className="h-4 w-4 text-muted-foreground" />
              Popup UI Preview
            </Button>
            <button
              type="button"
              onClick={onOpenInstallHelp}
              className="w-full text-left px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Load unpacked in Chrome →
            </button>
          </>
        )}

        <div className="flex items-center justify-between px-2 pt-1">
          <span className="text-xs text-muted-foreground">Appearance</span>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-muted-foreground" />
            ) : (
              <Moon className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>
        </div>

        <div className="px-2 pt-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>v1.0.0 · MIT</span>
          <a
            href="https://github.com/highvolthero/FlowCapture"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground transition-colors"
          >
            by highvolthero
          </a>
        </div>
      </div>
    </aside>
  );
}
