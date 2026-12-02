import {getSession, getSettings, subscribeStorageChanges} from '../storage/chromeStorage';
import type {CapturedEventPayload, RuntimeMessage} from '../types/messages';
import {DEFAULT_SETTINGS, IDLE_SESSION, type AppSettings, type RecordingSession} from '../types/settings';
import {getSafeInputPreview} from '../utils/redaction';
import {
  buildSemanticSelector,
  getAccessibleLabel,
  getContainerContext,
  getElementTypeDescription,
  getNormalizedElementBounds,
} from '../utils/selector';

declare global {
  interface Window {
    __FLOWCAPTURE_INSTALLED__?: boolean;
  }
}

(() => {
  if (window.__FLOWCAPTURE_INSTALLED__) {
    return;
  }
  window.__FLOWCAPTURE_INSTALLED__ = true;

  let currentSession: RecordingSession = {...IDLE_SESSION};
  let currentSettings: AppSettings = {...DEFAULT_SETTINGS};
  let widgetHost: HTMLDivElement | null = null;
  let timerInterval: number | null = null;
  let dragAbort: AbortController | null = null;
  let hiddenForScreenshot = false;

  const inputDebounceMap = new WeakMap<Element, number>();
  let scrollDebounceTimer: number | null = null;
  let lastScrollY = window.scrollY;

  function isWidgetEvent(event: Event): boolean {
    if (!widgetHost) return false;
    if (event.target instanceof Node && (event.target === widgetHost || widgetHost.contains(event.target))) {
      return true;
    }
    return typeof event.composedPath === 'function' && event.composedPath().includes(widgetHost);
  }

  function formatDuration(session: RecordingSession): string {
    if (!session.startedAt) return '00:00';
    const end = session.status === 'paused' && session.pausedAt ? session.pausedAt : Date.now();
    const elapsedMs = Math.max(0, end - session.startedAt - session.accumulatedPausedMs);
    const totalSeconds = Math.floor(elapsedMs / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function sendMessage(message: RuntimeMessage): void {
    try {
      chrome.runtime.sendMessage(message, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore if extension context invalidated
    }
  }

  function removeWidget(): void {
    if (timerInterval !== null) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
    if (dragAbort) {
      dragAbort.abort();
      dragAbort = null;
    }
    if (widgetHost) {
      widgetHost.remove();
      widgetHost = null;
    }
    hiddenForScreenshot = false;
  }

  function renderWidget(): void {
    if (currentSession.status === 'idle') {
      removeWidget();
      return;
    }

    if (!widgetHost) {
      widgetHost = document.createElement('div');
      widgetHost.id = 'flowcapture-floating-host';
      widgetHost.style.cssText =
        'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:"DM Sans",-apple-system,BlinkMacSystemFont,sans-serif;';
      const shadow = widgetHost.attachShadow({mode: 'open'});

      shadow.innerHTML = `
        <style>
          .fc-widget {
            display: flex;
            align-items: center;
            gap: 10px;
            background: #ffffff;
            color: #0f172a;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 8px 12px;
            box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.14), 0 4px 10px -4px rgba(15, 23, 42, 0.08);
            font-size: 13px;
            line-height: 1;
            user-select: none;
          }
          .fc-drag {
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: grab;
          }
          .fc-dot {
            width: 8px;
            height: 8px;
            border-radius: 9999px;
            background: #dc2626;
            flex-shrink: 0;
          }
          .fc-dot.paused {
            background: #d97706;
          }
          .fc-status {
            font-weight: 600;
            color: #0f172a;
          }
          .fc-timer {
            font-family: "JetBrains Mono", ui-monospace, monospace;
            font-variant-numeric: tabular-nums;
            font-size: 12px;
            color: #475569;
          }
          .fc-steps {
            font-variant-numeric: tabular-nums;
            font-size: 12px;
            color: #64748b;
          }
          .fc-divider {
            width: 1px;
            height: 18px;
            background: #e2e8f0;
          }
          .fc-btn {
            border: 1px solid #e2e8f0;
            background: #f8fafc;
            color: #0f172a;
            border-radius: 8px;
            padding: 6px 10px;
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            transition: background 120ms ease, border-color 120ms ease;
          }
          .fc-btn:hover {
            background: #f1f5f9;
          }
          .fc-stop {
            background: #4f46e5;
            border-color: #4f46e5;
            color: #ffffff;
          }
          .fc-stop:hover {
            background: #4338ca;
          }
        </style>
        <div class="fc-widget" role="region" aria-label="FlowCapture recording controls">
          <div class="fc-drag" id="fc-drag-handle" title="Drag to reposition">
            <span class="fc-dot" id="fc-dot"></span>
            <span class="fc-status" id="fc-status">Recording</span>
            <span class="fc-timer" id="fc-timer">00:00</span>
            <span aria-hidden="true" style="color:#cbd5e1">·</span>
            <span class="fc-steps" id="fc-steps">0 steps</span>
          </div>
          <span class="fc-divider"></span>
          <button class="fc-btn" id="fc-snap-btn" type="button" title="Capture current screen as a step">+ Step</button>
          <button class="fc-btn" id="fc-toggle-btn" type="button">Pause</button>
          <button class="fc-btn fc-stop" id="fc-stop-btn" type="button">Stop</button>
        </div>
      `;

      const dragHandle = shadow.getElementById('fc-drag-handle');
      if (dragHandle && widgetHost) {
        dragAbort = new AbortController();
        const {signal} = dragAbort;
        let dragging = false;
        let offsetX = 0;
        let offsetY = 0;
        dragHandle.addEventListener(
          'mousedown',
          (e) => {
            if (!widgetHost) return;
            dragging = true;
            const rect = widgetHost.getBoundingClientRect();
            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;
            widgetHost.style.right = 'auto';
            widgetHost.style.bottom = 'auto';
            widgetHost.style.left = `${rect.left}px`;
            widgetHost.style.top = `${rect.top}px`;
          },
          {signal}
        );
        window.addEventListener(
          'mousemove',
          (e) => {
            if (!dragging || !widgetHost) return;
            const x = Math.max(8, Math.min(window.innerWidth - widgetHost.offsetWidth - 8, e.clientX - offsetX));
            const y = Math.max(8, Math.min(window.innerHeight - widgetHost.offsetHeight - 8, e.clientY - offsetY));
            widgetHost.style.left = `${x}px`;
            widgetHost.style.top = `${y}px`;
          },
          {signal}
        );
        window.addEventListener(
          'mouseup',
          () => {
            dragging = false;
          },
          {signal}
        );
      }

      const snapBtn = shadow.getElementById('fc-snap-btn') as HTMLButtonElement | null;
      const toggleBtn = shadow.getElementById('fc-toggle-btn');
      const stopBtn = shadow.getElementById('fc-stop-btn');

      // Stop propagation on mousedown/pointerdown so host page listeners never swallow clicks
      for (const btn of [snapBtn, toggleBtn, stopBtn]) {
        btn?.addEventListener('mousedown', (e) => e.stopPropagation());
        btn?.addEventListener('pointerdown', (e) => e.stopPropagation());
      }

      snapBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (currentSession.status !== 'recording') return;
        emitCapturedEvent({
          actionType: 'manual',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: document.title ? `Review "${document.title.slice(0, 60)}"` : 'Capture current screen',
          elementType: 'screen',
          elementSelector: 'document',
          sensitiveDataRedacted: false,
        });
      });

      toggleBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (currentSession.status === 'recording') {
          currentSession = {
            ...currentSession,
            status: 'paused',
            pausedAt: Date.now(),
          };
          renderWidget();
          sendMessage({type: 'PAUSE_RECORDING'});
        } else {
          const pausedDuration = currentSession.pausedAt
            ? Date.now() - currentSession.pausedAt
            : 0;
          currentSession = {
            ...currentSession,
            status: 'recording',
            pausedAt: null,
            accumulatedPausedMs: currentSession.accumulatedPausedMs + Math.max(0, pausedDuration),
          };
          renderWidget();
          sendMessage({type: 'RESUME_RECORDING'});
        }
      });

      stopBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        currentSession = {...IDLE_SESSION};
        removeWidget();
        sendMessage({type: 'STOP_RECORDING', openDashboard: true});
      });

      document.documentElement.appendChild(widgetHost);
      timerInterval = window.setInterval(() => {
        const timerEl = widgetHost?.shadowRoot?.getElementById('fc-timer');
        if (timerEl) {
          timerEl.textContent = formatDuration(currentSession);
        }
      }, 500);
    }

    if (widgetHost) {
      widgetHost.style.visibility = hiddenForScreenshot ? 'hidden' : 'visible';
      widgetHost.style.opacity = hiddenForScreenshot ? '0' : '1';
    }

    const shadow = widgetHost.shadowRoot;
    if (!shadow) return;
    const dot = shadow.getElementById('fc-dot');
    const status = shadow.getElementById('fc-status');
    const timer = shadow.getElementById('fc-timer');
    const steps = shadow.getElementById('fc-steps');
    const toggleBtn = shadow.getElementById('fc-toggle-btn');
    const snapBtn = shadow.getElementById('fc-snap-btn') as HTMLButtonElement | null;

    const isPaused = currentSession.status === 'paused';
    dot?.classList.toggle('paused', isPaused);
    if (status) status.textContent = isPaused ? 'Paused' : 'Recording';
    if (timer) timer.textContent = formatDuration(currentSession);
    if (steps) {
      const count = currentSession.stepCount;
      steps.textContent = `${count} ${count === 1 ? 'step' : 'steps'}`;
    }
    if (toggleBtn) toggleBtn.textContent = isPaused ? 'Resume' : 'Pause';
    if (snapBtn) snapBtn.disabled = isPaused;
  }

  function emitCapturedEvent(payload: CapturedEventPayload): void {
    if (currentSession.status !== 'recording') return;
    sendMessage({type: 'CAPTURE_EVENT', payload});
  }

  function findInteractiveTarget(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) return null;
    const interactive = target.closest(
      'a, button, input, select, textarea, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], label'
    );
    return interactive ?? target;
  }

  document.addEventListener(
    'click',
    (event) => {
      if (currentSession.status !== 'recording' || isWidgetEvent(event)) return;
      const el = findInteractiveTarget(event.target);
      if (!el) return;

      if (el instanceof HTMLLabelElement && el.control) {
        const ctrl = el.control;
        if (ctrl instanceof HTMLSelectElement || ctrl instanceof HTMLTextAreaElement) return;
        if (ctrl instanceof HTMLInputElement) {
          const ctrlType = (ctrl.type || 'text').toLowerCase();
          if (ctrlType !== 'submit' && ctrlType !== 'button' && ctrlType !== 'reset') return;
        }
      }

      if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) return;
      if (el instanceof HTMLInputElement) {
        const type = (el.type || 'text').toLowerCase();
        if (type === 'checkbox' || type === 'radio') return;
        if (type !== 'submit' && type !== 'button' && type !== 'reset') return;
      }

      const label = getAccessibleLabel(el);
      const elementType = getElementTypeDescription(el);
      const containerContext = getContainerContext(el);

      emitCapturedEvent({
        actionType: 'click',
        url: window.location.href,
        pageTitle: document.title,
        timestamp: Date.now(),
        elementLabel: label,
        elementType,
        elementSelector: buildSemanticSelector(el),
        elementBounds: getNormalizedElementBounds(el),
        containerContext,
        sensitiveDataRedacted: false,
      });
    },
    true
  );

  document.addEventListener(
    'input',
    (event) => {
      if (currentSession.status !== 'recording' || isWidgetEvent(event)) return;
      const target = event.target;
      const isNativeInput =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
      const isContentEditable =
        !isNativeInput && target instanceof HTMLElement && target.isContentEditable;

      if (!isNativeInput && !isContentEditable) {
        return;
      }

      if (target instanceof HTMLInputElement) {
        const inputType = (target.type || 'text').toLowerCase();
        if (inputType === 'checkbox' || inputType === 'radio' || inputType === 'submit' || inputType === 'button') {
          return;
        }
      }

      const existingTimer = inputDebounceMap.get(target);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }

      const timerId = window.setTimeout(() => {
        inputDebounceMap.delete(target);
        if (currentSession.status !== 'recording') return;

        const rawValue = isNativeInput
          ? (target as HTMLInputElement | HTMLTextAreaElement).value
          : (target as HTMLElement).innerText || '';

        const {safeValue, redacted} = getSafeInputPreview(
          target,
          rawValue,
          currentSettings.autoRedactSensitive
        );
        const selector = buildSemanticSelector(target);
        emitCapturedEvent({
          actionType: 'input',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: getAccessibleLabel(target),
          elementType: isContentEditable ? 'rich text field' : getElementTypeDescription(target),
          elementSelector: selector,
          elementBounds: getNormalizedElementBounds(target),
          containerContext: getContainerContext(target),
          valuePreview: safeValue,
          sensitiveDataRedacted: redacted,
          groupKey: `input:${window.location.pathname}:${selector}`,
        });
      }, 650);

      inputDebounceMap.set(target, timerId);
    },
    true
  );

  document.addEventListener(
    'change',
    (event) => {
      if (currentSession.status !== 'recording' || isWidgetEvent(event)) return;
      const target = event.target;

      if (target instanceof HTMLSelectElement) {
        const selectedOption = target.options[target.selectedIndex];
        const {redacted} = getSafeInputPreview(
          target,
          selectedOption?.text || '',
          currentSettings.autoRedactSensitive
        );
        emitCapturedEvent({
          actionType: 'select',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: getAccessibleLabel(target),
          elementType: 'dropdown',
          elementSelector: buildSemanticSelector(target),
          elementBounds: getNormalizedElementBounds(target),
          containerContext: getContainerContext(target),
          selectedOptionText: redacted ? undefined : selectedOption?.text?.trim(),
          sensitiveDataRedacted: redacted,
        });
      } else if (target instanceof HTMLInputElement && target.type === 'checkbox') {
        emitCapturedEvent({
          actionType: 'checkbox',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: getAccessibleLabel(target),
          elementType: 'checkbox',
          elementSelector: buildSemanticSelector(target),
          elementBounds: getNormalizedElementBounds(target),
          containerContext: getContainerContext(target),
          checked: target.checked,
          sensitiveDataRedacted: false,
        });
      } else if (target instanceof HTMLInputElement && target.type === 'radio') {
        emitCapturedEvent({
          actionType: 'radio',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: getAccessibleLabel(target),
          elementType: 'radio button',
          elementSelector: buildSemanticSelector(target),
          elementBounds: getNormalizedElementBounds(target),
          containerContext: getContainerContext(target),
          checked: target.checked,
          sensitiveDataRedacted: false,
        });
      }
    },
    true
  );

  document.addEventListener(
    'submit',
    (event) => {
      if (currentSession.status !== 'recording' || isWidgetEvent(event)) return;
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
      const label =
        getAccessibleLabel(form) || (submitBtn ? getAccessibleLabel(submitBtn) : '') || '';

      emitCapturedEvent({
        actionType: 'submit',
        url: window.location.href,
        pageTitle: document.title,
        timestamp: Date.now(),
        elementLabel: label,
        elementType: 'form',
        elementSelector: buildSemanticSelector(form),
        elementBounds: getNormalizedElementBounds(form),
        containerContext: '',
        sensitiveDataRedacted: false,
      });
    },
    true
  );

  window.addEventListener(
    'scroll',
    () => {
      if (currentSession.status !== 'recording' || !currentSettings.captureScrolls) return;
      if (scrollDebounceTimer !== null) {
        window.clearTimeout(scrollDebounceTimer);
      }
      scrollDebounceTimer = window.setTimeout(() => {
        scrollDebounceTimer = null;
        if (currentSession.status !== 'recording' || !currentSettings.captureScrolls) return;
        const delta = window.scrollY - lastScrollY;
        if (Math.abs(delta) < 300) return;
        const direction = delta > 0 ? 'down' : 'up';
        lastScrollY = window.scrollY;

        emitCapturedEvent({
          actionType: 'scroll',
          url: window.location.href,
          pageTitle: document.title,
          timestamp: Date.now(),
          elementLabel: direction === 'down' ? 'Scroll down' : 'Scroll up',
          elementType: 'page',
          elementSelector: 'window',
          scrollDirection: direction,
          sensitiveDataRedacted: false,
          groupKey: `scroll:${window.location.pathname}:${direction}`,
        });
      }, 1000);
    },
    {passive: true}
  );

  chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
    if (message.type === 'PING_CONTENT') {
      sendResponse({ok: true});
      return false;
    }
    if (message.type === 'HIDE_WIDGET') {
      hiddenForScreenshot = true;
      if (widgetHost) {
        widgetHost.style.visibility = 'hidden';
        widgetHost.style.opacity = '0';
      }
      // Wait 2 animation frames so Chrome's compositor paints without the floating widget
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          sendResponse({ok: true});
        });
      });
      return true;
    }
    if (message.type === 'SHOW_WIDGET') {
      hiddenForScreenshot = false;
      if (widgetHost && currentSession.status !== 'idle') {
        widgetHost.style.visibility = 'visible';
        widgetHost.style.opacity = '1';
      }
      sendResponse({ok: true});
      return false;
    }
    if (message.type === 'SESSION_UPDATED') {
      currentSession = message.session;
      renderWidget();
      sendResponse({ok: true});
      return false;
    }
    return false;
  });

  subscribeStorageChanges({
    onSession: (session) => {
      currentSession = session;
      renderWidget();
    },
    onSettings: (settings) => {
      currentSettings = settings;
    },
  });

  Promise.all([getSession(), getSettings()]).then(([session, settings]) => {
    currentSession = session;
    currentSettings = settings;
    renderWidget();
  });
})();
