import type {ElementBounds} from '../types/guide';

function cleanText(raw?: string | null): string {
  if (!raw) {
    return '';
  }
  return raw.replace(/\s+/g, ' ').trim().slice(0, 90);
}

export function getAccessibleLabel(el: Element): string {
  // 1. Explicit ARIA label
  const ariaLabel = cleanText(el.getAttribute('aria-label'));
  if (ariaLabel) {
    return ariaLabel;
  }

  // 2. aria-labelledby
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => cleanText(document.getElementById(id)?.textContent))
      .filter(Boolean)
      .join(' ');
    if (text) {
      return cleanText(text);
    }
  }

  // 3. Associated <label for="..."> or wrapping <label>
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      const labelText = cleanText(label?.textContent);
      if (labelText) {
        return labelText;
      }
    }
    const parentLabel = el.closest('label');
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('input, select, textarea').forEach((child) => child.remove());
      const labelText = cleanText(clone.textContent);
      if (labelText) {
        return labelText;
      }
    }
    const placeholder = cleanText(el.getAttribute('placeholder'));
    if (placeholder) {
      return placeholder;
    }
    const nameAttr = cleanText(el.getAttribute('name'));
    if (nameAttr) {
      return nameAttr.replace(/[_-]+/g, ' ');
    }
  }

  // 4. Image alt or button/link title or innerText
  if (el instanceof HTMLImageElement) {
    const alt = cleanText(el.alt);
    if (alt) {
      return alt;
    }
  }

  const title = cleanText(el.getAttribute('title'));
  if (title) {
    return title;
  }

  if (el instanceof HTMLInputElement && (el.type === 'submit' || el.type === 'button')) {
    const val = cleanText(el.value);
    if (val) {
      return val;
    }
  }

  const textContent = cleanText(el.textContent);
  if (textContent) {
    return textContent;
  }

  const imgInside = el.querySelector('img[alt], svg[aria-label]');
  if (imgInside) {
    const altOrAria = cleanText(imgInside.getAttribute('alt') || imgInside.getAttribute('aria-label'));
    if (altOrAria) {
      return altOrAria;
    }
  }

  return '';
}

export function getContainerContext(el: Element): string {
  if (el.closest('nav, [role="navigation"]')) {
    return 'navigation menu';
  }
  if (el.closest('[role="dialog"], dialog, [aria-modal="true"]')) {
    return 'modal dialog';
  }
  if (el.closest('aside, [role="complementary"]')) {
    return 'sidebar';
  }
  if (el.closest('header, [role="banner"]')) {
    return 'top header';
  }
  if (el.closest('footer, [role="contentinfo"]')) {
    return 'footer';
  }
  if (el.closest('table, [role="grid"]')) {
    return 'table';
  }
  if (el.closest('form')) {
    return 'form';
  }
  return '';
}

export function getElementTypeDescription(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute('role') || '').toLowerCase();

  if (tag === 'a' || role === 'link') return 'link';
  if (tag === 'button' || role === 'button') return 'button';
  if (tag === 'select' || role === 'combobox' || role === 'listbox') return 'dropdown';
  if (tag === 'textarea') return 'text area';
  if (tag === 'input') {
    const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
    if (type === 'checkbox' || role === 'checkbox') return 'checkbox';
    if (type === 'radio' || role === 'radio') return 'radio button';
    if (type === 'search') return 'search field';
    if (type === 'submit') return 'submit button';
    if (type === 'email') return 'email field';
    if (type === 'password') return 'password field';
    return 'field';
  }
  if (role === 'menuitem') return 'menu item';
  if (role === 'tab') return 'tab';
  if (role === 'switch') return 'toggle switch';
  return 'element';
}

export function buildSemanticSelector(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id && !/\d{4,}/.test(el.id)) {
    return `#${el.id}`;
  }
  const testId = el.getAttribute('data-testid') || el.getAttribute('data-test');
  if (testId) {
    return `${tag}[data-testid="${testId}"]`;
  }
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) {
    return `${tag}[aria-label="${ariaLabel.slice(0, 40)}"]`;
  }
  const name = el.getAttribute('name');
  if (name) {
    return `${tag}[name="${name}"]`;
  }
  const classes =
    typeof el.className === 'string'
      ? el.className
          .split(/\s+/)
          .filter((c) => c && !c.includes(':') && c.length < 28)
          .slice(0, 2)
      : [];
  return classes.length > 0 ? `${tag}.${classes.join('.')}` : tag;
}

export function getNormalizedElementBounds(el: Element): ElementBounds | undefined {
  const rect = el.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) {
    return undefined;
  }
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  return {
    x: Math.max(0, Math.min(1, rect.left / vw)),
    y: Math.max(0, Math.min(1, rect.top / vh)),
    width: Math.max(0.01, Math.min(1, rect.width / vw)),
    height: Math.max(0.01, Math.min(1, rect.height / vh)),
    viewportWidth: vw,
    viewportHeight: vh,
  };
}
