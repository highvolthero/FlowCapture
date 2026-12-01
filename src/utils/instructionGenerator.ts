import type {CapturedEventPayload} from '../types/messages';
import {getWebsiteLabel} from './url';

function quote(label: string): string {
  return label ? `"${label}"` : '';
}

export function generateInstruction(event: CapturedEventPayload): string {
  const label = event.elementLabel.trim();
  const contextSuffix = event.containerContext ? ` in the ${event.containerContext}` : '';

  switch (event.actionType) {
    case 'navigate': {
      const title = event.pageTitle?.trim();
      const host = getWebsiteLabel(event.url);
      if (title && host) {
        return `Navigate to ${title} (${host}).`;
      }
      return host ? `Navigate to ${host}.` : 'Navigate to the next page.';
    }

    case 'click': {
      if (event.elementType === 'tab') {
        return label ? `Switch to the ${quote(label)} tab${contextSuffix}.` : `Switch tabs${contextSuffix}.`;
      }
      if (event.elementType === 'link') {
        return label ? `Click the ${quote(label)} link${contextSuffix}.` : `Click the link${contextSuffix}.`;
      }
      if (event.elementType === 'toggle switch') {
        return label ? `Toggle ${quote(label)}${contextSuffix}.` : `Toggle the switch${contextSuffix}.`;
      }
      if (event.elementType === 'menu item') {
        return label ? `Select ${quote(label)} from the menu.` : 'Select the menu item.';
      }
      if (label) {
        return `Click ${quote(label)}${contextSuffix}.`;
      }
      return `Click the ${event.elementType || 'element'}${contextSuffix}.`;
    }

    case 'input': {
      if (event.sensitiveDataRedacted) {
        if (label) {
          return `Enter your ${label.toLowerCase()} in the ${quote(label)} field (value redacted).`;
        }
        return 'Enter your sensitive information in the protected field (value redacted).';
      }
      if (event.elementType === 'search field' || /search/i.test(label)) {
        return event.valuePreview
          ? `Enter "${event.valuePreview}" in the search field.`
          : 'Enter your search term in the search field.';
      }
      if (label) {
        return event.valuePreview
          ? `Type "${event.valuePreview}" into the ${quote(label)} field.`
          : `Enter a value in the ${quote(label)} field.`;
      }
      return 'Enter text in the input field.';
    }

    case 'select': {
      const option = event.selectedOptionText?.trim();
      if (option && label) {
        return `Select "${option}" from the ${quote(label)} dropdown.`;
      }
      if (option) {
        return `Select "${option}" from the dropdown menu.`;
      }
      if (label) {
        return `Select an option from the ${quote(label)} dropdown.`;
      }
      return 'Select the appropriate option from the dropdown menu.';
    }

    case 'checkbox': {
      const verb = event.checked === false ? 'Uncheck' : 'Check';
      if (label) {
        return `${verb} the ${quote(label)} checkbox.`;
      }
      return `${verb} the checkbox.`;
    }

    case 'radio': {
      if (label) {
        return `Select the ${quote(label)} radio option.`;
      }
      return 'Select the radio option.';
    }

    case 'submit': {
      if (label) {
        return `Submit the ${quote(label)} form.`;
      }
      return 'Submit the form.';
    }

    case 'scroll': {
      return event.scrollDirection === 'up'
        ? 'Scroll up on the page.'
        : 'Scroll down on the page.';
    }

    case 'manual':
    default:
      return label || 'Describe this step.';
  }
}

export function generateAutoGuideTitle(pageTitle?: string, url?: string): string {
  const cleanTitle = (pageTitle || '')
    .replace(/\s*[|\-–—]\s*[^|\-–—]{2,30}$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const host = getWebsiteLabel(url);

  if (cleanTitle && cleanTitle.length >= 3 && cleanTitle.length <= 56) {
    return `${cleanTitle} Workflow`;
  }
  if (host && host !== 'Local Workspace') {
    return `Workflow on ${host}`;
  }
  return 'Untitled Workflow Guide';
}
