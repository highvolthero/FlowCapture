import {
  Copy,
  FileText,
  MoreHorizontal,
  Plus,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {useState} from 'react';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {Button} from '../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import type {Guide} from '../types/guide';
import {cn} from '../utils/cn';

interface GuideGridProps {
  guides: Guide[];
  loading: boolean;
  searchQuery: string;
  emptyTitle: string;
  emptyDescription: string;
  onSelectGuide: (guideId: string) => void;
  onCreateManual: () => void;
  onImportBackup: () => void;
  onDuplicate: (guideId: string) => void;
  onToggleFavourite: (guideId: string) => void;
  onDelete: (guideId: string) => Promise<void>;
}

function formatDate(ts: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ts));
}

export function GuideGrid({
  guides,
  loading,
  searchQuery,
  emptyTitle,
  emptyDescription,
  onSelectGuide,
  onCreateManual,
  onImportBackup,
  onDuplicate,
  onToggleFavourite,
  onDelete,
}: GuideGridProps) {
  const [deleteTarget, setDeleteTarget] = useState<Guide | null>(null);

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div
            key={n}
            className="rounded-xl border border-border bg-card overflow-hidden animate-pulse"
          >
            <div className="aspect-[16/10] bg-secondary" />
            <div className="p-4 space-y-2.5">
              <div className="h-4 w-3/4 rounded bg-secondary" />
              <div className="h-3 w-1/2 rounded bg-secondary" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (guides.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/40 px-6 py-14 text-center max-w-xl mx-auto mt-6">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background">
          <FileText className="h-5 w-5 text-muted-foreground" />
        </div>
        <h3 className="text-base font-semibold text-foreground">
          {searchQuery ? 'No matching guides' : emptyTitle}
        </h3>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-md mx-auto">
          {searchQuery
            ? `No guides matched "${searchQuery}". Try another keyword or clear your search.`
            : emptyDescription}
        </p>
        {!searchQuery && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button onClick={onCreateManual}>
              <Plus className="h-4 w-4" />
              Create Manual Guide
            </Button>
            <Button variant="outline" onClick={onImportBackup}>
              <Upload className="h-4 w-4" />
              Import Backup
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {guides.map((guide) => {
          const thumb = guide.steps.find((s) => Boolean(s.screenshot))?.screenshot;
          return (
            <div
              key={guide.id}
              className="group rounded-xl border border-border bg-background hover:border-primary/40 transition-colors duration-150 overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => onSelectGuide(guide.id)}
                className="relative aspect-[16/10] w-full bg-card border-b border-border overflow-hidden text-left cursor-pointer"
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={`${guide.title} preview`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-2 px-6 text-center bg-gradient-to-br from-card to-secondary/60">
                    <FileText className="h-6 w-6 text-muted-foreground/70" />
                    <span className="text-xs text-muted-foreground line-clamp-1">
                      {guide.steps.length === 0 ? 'No steps yet' : guide.steps[0].instruction}
                    </span>
                  </div>
                )}
              </button>

              <div className="p-4 flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectGuide(guide.id)}
                  className="min-w-0 text-left flex-1 cursor-pointer"
                >
                  <h3 className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                    {guide.title}
                  </h3>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                    <span className="truncate max-w-[120px]">{guide.website}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(guide.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {guide.steps.length} {guide.steps.length === 1 ? 'step' : 'steps'}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavourite(guide.id)}
                    aria-label={guide.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                  >
                    <Star
                      className={cn(
                        'h-4 w-4',
                        guide.isFavourite && 'fill-amber-500 text-amber-500'
                      )}
                    />
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Guide actions"
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onDuplicate(guide.id)}>
                        <Copy className="h-4 w-4" />
                        Duplicate guide
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setDeleteTarget(guide)}
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete guide
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete guide?"
        description={`"${deleteTarget?.title ?? ''}" and all of its screenshots will be permanently removed from local storage.`}
        confirmLabel="Delete guide"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await onDelete(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
