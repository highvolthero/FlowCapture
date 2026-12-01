const RESTRICTED_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'edge://',
  'about:',
  'view-source:',
  'devtools://',
  'file://',
  'data:',
  'blob:',
];

const RESTRICTED_HOSTS = [
  'chrome.google.com',
  'chromewebstore.google.com',
  'microsoftedge.microsoft.com',
];

export function isRestrictedUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return true;
  }
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) {
    return true;
  }
  if (RESTRICTED_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return true;
    }
    if (RESTRICTED_HOSTS.includes(parsed.hostname.toLowerCase())) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function sanitizeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getWebsiteLabel(rawUrl?: string | null): string {
  if (!rawUrl) {
    return 'Local Workspace';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.hostname.replace(/^www\./, '');
    }
    return rawUrl;
  } catch {
    return rawUrl.slice(0, 48);
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
