const SENSITIVE_INPUT_TYPES = new Set(['password', 'hidden']);

const SENSITIVE_AUTOCOMPLETE = new Set([
  'current-password',
  'new-password',
  'one-time-code',
  'cc-number',
  'cc-exp',
  'cc-exp-month',
  'cc-exp-year',
  'cc-csc',
  'cc-name',
  'cc-type',
]);

const SENSITIVE_PATTERNS = [
  /pass(word|code|phrase)/i,
  /\bpwd\b/i,
  /\bpin\b/i,
  /\bcvv\b/i,
  /\bcvc\b/i,
  /security[-_\s]?code/i,
  /card[-_\s]?(number|num|no)/i,
  /credit[-_\s]?card/i,
  /debit[-_\s]?card/i,
  /expir(ation|y)/i,
  /\bssn\b/i,
  /social[-_\s]?security/i,
  /tax[-_\s]?id/i,
  /api[-_\s]?key/i,
  /secret/i,
  /auth[-_\s]?token/i,
  /access[-_\s]?token/i,
  /bearer/i,
  /private[-_\s]?key/i,
  /\botp\b/i,
  /2fa|mfa|verification[-_\s]?code/i,
  /routing[-_\s]?number/i,
  /account[-_\s]?number/i,
  /iban|swift/i,
];

const VALUE_SECRET_PATTERNS = [
  /^(?:\d[ -]*?){13,19}$/, // Credit card length numbers
  /^\d{3}-\d{2}-\d{4}$/, // SSN
  /^(sk|pk|ghp|gho|AIza|xoxb|xoxp)[-_A-Za-z0-9]{10,}/, // Common API tokens
  /^eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWT
];

export function isSensitiveElement(el: Element): boolean {
  const isFormControl =
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement;
  const isEditable = el instanceof HTMLElement && el.isContentEditable;
  if (!isFormControl && !isEditable) {
    return false;
  }

  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (SENSITIVE_INPUT_TYPES.has(type)) {
      return true;
    }
  }

  const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase().trim();
  if (autocomplete && autocomplete.split(/\s+/).some((token) => SENSITIVE_AUTOCOMPLETE.has(token))) {
    return true;
  }

  if (el.hasAttribute('data-sensitive') || el.hasAttribute('data-private') || el.closest('[data-sensitive="true"]')) {
    return true;
  }

  const descriptorParts = [
    el.getAttribute('name'),
    el.getAttribute('id'),
    el.getAttribute('aria-label'),
    el.getAttribute('placeholder'),
    el.className && typeof el.className === 'string' ? el.className : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(descriptorParts))) {
    return true;
  }

  // Check associated label text
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label?.textContent && SENSITIVE_PATTERNS.some((p) => p.test(label.textContent || ''))) {
      return true;
    }
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel?.textContent && SENSITIVE_PATTERNS.some((p) => p.test(wrappingLabel.textContent || ''))) {
    return true;
  }

  return false;
}

export function isSensitiveValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  return VALUE_SECRET_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function getSafeInputPreview(el: Element, rawValue: string, autoRedact: boolean): {
  safeValue: string | undefined;
  redacted: boolean;
} {
  const sensitiveField = isSensitiveElement(el);
  const sensitiveContent = isSensitiveValue(rawValue);

  if (sensitiveField || (autoRedact && sensitiveContent)) {
    return {safeValue: undefined, redacted: true};
  }

  const clean = rawValue.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return {safeValue: undefined, redacted: false};
  }
  // Keep only short non-sensitive preview (e.g. search query)
  return {
    safeValue: clean.length > 48 ? `${clean.slice(0, 48)}…` : clean,
    redacted: false,
  };
}
