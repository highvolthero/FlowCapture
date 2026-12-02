import {sanitizeExternalUrl} from './url';

export type FeedbackCategory = 'bug' | 'feature' | 'site' | 'general';

export interface FeedbackDraft {
  category: FeedbackCategory;
  rating: number | null;
  title: string;
  details: string;
  siteUrl?: string;
  includeEnvironment: boolean;
  environmentSummary?: string;
}

export const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug Report',
  feature: 'Feature Idea',
  site: 'Site Compatibility',
  general: 'General Feedback',
};

export function getEnvironmentSummary(): string {
  if (typeof navigator === 'undefined') {
    return 'FlowCapture v1.0.0';
  }
  const chromeMatch = navigator.userAgent.match(/Chrome\/([\d.]+)/);
  const browserStr = chromeMatch ? `Chrome ${chromeMatch[1]}` : 'Web Browser';
  const platform = navigator.platform || 'Unknown OS';
  return `FlowCapture v1.0.0 · ${browserStr} · ${platform}`;
}

export function buildFeedbackReport(draft: FeedbackDraft): string {
  const lines: string[] = [];
  const label = CATEGORY_LABELS[draft.category];

  lines.push(`### ${label}: ${draft.title.trim() || 'Untitled feedback'}`);
  lines.push('');
  if (draft.rating && draft.rating >= 1 && draft.rating <= 5) {
    lines.push(`**Rating:** ${draft.rating}/5`);
  }
  if (draft.siteUrl?.trim()) {
    lines.push(`**Website / Page:** ${draft.siteUrl.trim()}`);
  }
  if (draft.includeEnvironment) {
    lines.push(`**Environment:** ${draft.environmentSummary || getEnvironmentSummary()}`);
  }
  lines.push('');
  lines.push('**Details:**');
  lines.push(draft.details.trim() || '(No additional details provided)');

  return lines.join('\n').trim();
}

export function buildGitHubIssueUrl(repoUrl: string, draft: FeedbackDraft): string | null {
  const safe = sanitizeExternalUrl(repoUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    if (!/github\.com$/i.test(parsed.hostname)) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\.git$/i, '').replace(/\/+$/, '');
    const segments = cleanPath.split('/').filter(Boolean);
    if (segments.length < 2) {
      return null;
    }
    const base = `https://github.com/${segments[0]}/${segments[1]}/issues/new`;
    const label = draft.category === 'feature' ? 'enhancement' : 'bug';
    const titlePrefix = draft.category === 'feature' ? '[Feature]: ' : '[Feedback]: ';
    const title = `${titlePrefix}${draft.title.trim() || CATEGORY_LABELS[draft.category]}`;
    const body = buildFeedbackReport(draft);
    const params = new URLSearchParams({
      title,
      body,
      labels: label,
    });
    return `${base}?${params.toString()}`;
  } catch {
    return null;
  }
}

export function isValidWeb3FormsKey(raw?: string): boolean {
  const key = (raw || '').trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
}

export function normalizeWebhookUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const safe = sanitizeExternalUrl(trimmed);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    if (parsed.protocol === 'https:' || parsed.hostname === 'localhost') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function buildFeedbackJsonPayload(draft: FeedbackDraft): Record<string, unknown> {
  const report = buildFeedbackReport(draft);
  const category = CATEGORY_LABELS[draft.category];
  return {
    subject: `[FlowCapture ${category}] ${draft.title.trim() || 'Anonymous Feedback'}`,
    category,
    rating: draft.rating ?? undefined,
    summary: draft.title.trim() || undefined,
    details: draft.details.trim() || undefined,
    website: draft.siteUrl?.trim() || undefined,
    environment: draft.includeEnvironment
      ? draft.environmentSummary || getEnvironmentSummary()
      : undefined,
    // Compatible with Formspree/generic JSON endpoints and Discord/Slack webhooks
    message: report,
    content: report,
  };
}

export function hasFeedbackChannelConfigured(accessKey?: string, webhookUrl?: string): boolean {
  return isValidWeb3FormsKey(accessKey) || Boolean(normalizeWebhookUrl(webhookUrl));
}

export async function submitAnonymousFeedback(
  config: {accessKey?: string; webhookUrl?: string},
  draft: FeedbackDraft
): Promise<{ok: boolean; error?: string}> {
  const key = (config.accessKey || '').trim();
  const webhook = normalizeWebhookUrl(config.webhookUrl);
  const report = buildFeedbackReport(draft);
  const category = CATEGORY_LABELS[draft.category];
  const subject = `[FlowCapture ${category}] ${draft.title.trim() || 'Anonymous Feedback'}`;

  if (isValidWeb3FormsKey(key)) {
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: key,
          from_name: 'FlowCapture Anonymous User',
          subject,
          category,
          rating: draft.rating ? `${draft.rating}/5` : 'Not rated',
          website: draft.siteUrl?.trim() || 'N/A',
          environment: draft.includeEnvironment
            ? draft.environmentSummary || getEnvironmentSummary()
            : 'Excluded by user',
          message: report,
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;
      if (!response.ok || result?.success === false) {
        return {
          ok: false,
          error: result?.message || `Submission failed (HTTP ${response.status}).`,
        };
      }
      return {ok: true};
    } catch {
      return {
        ok: false,
        error: 'Could not reach feedback relay. Please copy the report instead.',
      };
    }
  }

  if (webhook) {
    try {
      const response = await fetch(webhook, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(buildFeedbackJsonPayload(draft)),
      });
      if (!response.ok) {
        return {ok: false, error: `Webhook returned HTTP ${response.status}.`};
      }
      return {ok: true};
    } catch {
      return {
        ok: false,
        error: 'Could not reach webhook endpoint. Please copy the report instead.',
      };
    }
  }

  return {
    ok: false,
    error: 'Add a free Web3Forms Access Key or Webhook URL in Settings first.',
  };
}
