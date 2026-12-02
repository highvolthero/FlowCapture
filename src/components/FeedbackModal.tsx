import {
  Bug,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Lightbulb,
  MessageSquare,
  MessageSquarePlus,
  Send,
  Star,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {toast} from 'sonner';
import {
  DEFAULT_FEEDBACK_WEBHOOK_URL,
  DEFAULT_GITHUB_REPO_URL,
  DEFAULT_WEB3FORMS_ACCESS_KEY,
} from '../config/feedback';
import {
  buildFeedbackReport,
  buildGitHubIssueUrl,
  getEnvironmentSummary,
  hasFeedbackChannelConfigured,
  submitAnonymousFeedback,
  type FeedbackCategory,
} from '../utils/feedbackBuilder';
import {cn} from '../utils/cn';
import {Button} from './ui/button';
import {Checkbox} from './ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import {Input} from './ui/input';
import {Textarea} from './ui/textarea';

interface FeedbackModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CATEGORIES: Array<{
  id: FeedbackCategory;
  label: string;
  icon: typeof Bug;
}> = [
  {id: 'bug', label: 'Bug Report', icon: Bug},
  {id: 'feature', label: 'Feature Idea', icon: Lightbulb},
  {id: 'site', label: 'Site Issue', icon: Globe},
  {id: 'general', label: 'General', icon: MessageSquare},
];

export function FeedbackModal({open, onOpenChange}: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [rating, setRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [includeEnvironment, setIncludeEnvironment] = useState(true);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setCopied(false);
      setSubmitted(false);
    }
  }, [open]);

  const draft = useMemo(
    () => ({
      category,
      rating,
      title,
      details,
      siteUrl: category === 'bug' || category === 'site' ? siteUrl : undefined,
      includeEnvironment,
      environmentSummary: getEnvironmentSummary(),
    }),
    [category, rating, title, details, siteUrl, includeEnvironment]
  );

  const hasContent = title.trim().length > 0 || details.trim().length > 0;
  const canSubmitFeedback = hasFeedbackChannelConfigured(
    DEFAULT_WEB3FORMS_ACCESS_KEY,
    DEFAULT_FEEDBACK_WEBHOOK_URL
  );

  const githubUrl = useMemo(
    () => (hasContent ? buildGitHubIssueUrl(DEFAULT_GITHUB_REPO_URL, draft) : null),
    [draft, hasContent]
  );

  const resetForm = () => {
    setTitle('');
    setDetails('');
    setSiteUrl('');
    setRating(null);
    setCopied(false);
  };

  const handleCopyReport = async () => {
    if (!hasContent) {
      toast.error('Enter a summary or description before copying.');
      return;
    }
    try {
      const report = buildFeedbackReport(draft);
      await navigator.clipboard.writeText(report);
      setCopied(true);
      toast.success('Feedback report copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not access clipboard.');
    }
  };

  const handleAnonymousSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasContent) {
      toast.error('Please enter a summary or description.');
      return;
    }
    if (!canSubmitFeedback) {
      await handleCopyReport();
      return;
    }

    setSubmitting(true);
    const result = await submitAnonymousFeedback(
      {
        accessKey: DEFAULT_WEB3FORMS_ACCESS_KEY,
        webhookUrl: DEFAULT_FEEDBACK_WEBHOOK_URL,
      },
      draft
    );
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error || 'Could not submit feedback.');
      return;
    }

    setSubmitted(true);
    toast.success('Thank you! Anonymous feedback submitted.');
    resetForm();
    window.setTimeout(() => {
      onOpenChange(false);
    }, 1100);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-primary" />
            Send Anonymous Feedback
          </DialogTitle>
          <DialogDescription>
            Share a bug report, site issue, or feature idea anonymously. No sign-in, email address, guides, or screenshots are ever sent.
          </DialogDescription>
        </DialogHeader>

        {submitted ? (
          <div className="py-8 text-center space-y-2.5">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Check className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-foreground">Feedback received</h3>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Your anonymous feedback has been submitted to help improve FlowCapture.
            </p>
          </div>
        ) : (
          <form onSubmit={handleAnonymousSubmit} className="space-y-4">
            {/* Category selection */}
            <div className="grid grid-cols-4 gap-2">
              {CATEGORIES.map((item) => {
                const Icon = item.icon;
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-primary bg-accent/60 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-card hover:text-foreground'
                    )}
                  >
                    <Icon className={cn('h-4 w-4', active && 'text-primary')} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Optional Rating */}
            <div className="flex items-center justify-between rounded-lg border border-border bg-card/50 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                How has FlowCapture felt so far?
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => {
                  const filled = rating !== null && value <= rating;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-label={`Rate ${value} out of 5`}
                      onClick={() => setRating(rating === value ? null : value)}
                      className="p-1 rounded hover:bg-secondary cursor-pointer transition-colors"
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          filled ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground'
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="fc-feedback-title">
                Summary
              </label>
              <Input
                id="fc-feedback-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'feature'
                    ? 'e.g., Support keyboard shortcut to annotate steps'
                    : 'e.g., Dropdown step missed on Notion settings page'
                }
              />
            </div>

            {(category === 'bug' || category === 'site') && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground" htmlFor="fc-feedback-url">
                  Website or Page URL <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <Input
                  id="fc-feedback-url"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://app.example.com/settings"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="fc-feedback-details">
                Details
              </label>
              <Textarea
                id="fc-feedback-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="What happened, what did you expect, or what would make FlowCapture more helpful?"
                className="min-h-[100px]"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-border bg-card/50 px-3 py-2.5 text-xs cursor-pointer">
              <Checkbox
                checked={includeEnvironment}
                onCheckedChange={(v) => setIncludeEnvironment(Boolean(v))}
                className="mt-0.5"
              />
              <span className="text-muted-foreground leading-relaxed">
                Include app & browser version (<span className="font-mono text-foreground">{getEnvironmentSummary()}</span>). Never includes identity, guides, or screenshots.
              </span>
            </label>

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              <Button
                type="button"
                variant={canSubmitFeedback ? 'outline' : 'default'}
                size="sm"
                onClick={handleCopyReport}
                disabled={!hasContent}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy Report'}
              </Button>

              <div className="flex items-center gap-2">
                {githubUrl && (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        toast.success('Opened pre-filled issue on GitHub.');
                      }}
                    >
                      <ExternalLink className="h-4 w-4" />
                      GitHub Issue
                    </a>
                  </Button>
                )}

                {canSubmitFeedback && (
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!hasContent || submitting}
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Sending…' : 'Submit Anonymously'}
                  </Button>
                )}
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
