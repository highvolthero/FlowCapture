import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

// Minimal DOM globals so browser-first modules can be tested directly in Node
class FakeElement {
  tagName = 'DIV';
  id = '';
  className = '';
  isContentEditable = false;
  private attrs = new Map<string, string>();
  constructor(tagName = 'DIV', attrs: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    for (const [k, v] of Object.entries(attrs)) {
      this.attrs.set(k.toLowerCase(), v);
      if (k === 'id') this.id = v;
      if (k === 'class') this.className = v;
    }
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name.toLowerCase()) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name.toLowerCase());
  }
  closest(): null {
    return null;
  }
}

class FakeHTMLElement extends FakeElement {}
class FakeHTMLInputElement extends FakeHTMLElement {
  type: string;
  constructor(type = 'text', attrs: Record<string, string> = {}) {
    super('INPUT', attrs);
    this.type = type;
  }
}
class FakeHTMLTextAreaElement extends FakeHTMLElement {
  constructor(attrs: Record<string, string> = {}) {
    super('TEXTAREA', attrs);
  }
}
class FakeHTMLSelectElement extends FakeHTMLElement {
  constructor(attrs: Record<string, string> = {}) {
    super('SELECT', attrs);
  }
}

Object.assign(globalThis, {
  Element: FakeElement,
  HTMLElement: FakeHTMLElement,
  HTMLInputElement: FakeHTMLInputElement,
  HTMLTextAreaElement: FakeHTMLTextAreaElement,
  HTMLSelectElement: FakeHTMLSelectElement,
  CSS: {escape: (v: string) => v},
  document: {
    querySelector: () => null,
  },
});

async function runTests() {
  const {isSensitiveElement, isSensitiveValue, getSafeInputPreview} = await import(
    '../src/utils/redaction'
  );
  const {generateInstruction, generateAutoGuideTitle} = await import(
    '../src/utils/instructionGenerator'
  );
  const {sanitizeExternalUrl, getWebsiteLabel, escapeHtml} = await import('../src/utils/url');
  const {buildMarkdownContent} = await import('../src/services/exportMarkdown');
  const {
    buildFeedbackJsonPayload,
    buildFeedbackReport,
    buildGitHubIssueUrl,
    hasFeedbackChannelConfigured,
    isValidWeb3FormsKey,
    normalizeWebhookUrl,
  } = await import('../src/utils/feedbackBuilder');

  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  };

  console.log('\nFlowCapture Automated Test Suite\n');

  await test('Redaction: detects sensitive value patterns (cards, SSN, JWT, API keys)', () => {
    assert.equal(isSensitiveValue('4111 1111 1111 1111'), true);
    assert.equal(isSensitiveValue('123-45-6789'), true);
    assert.equal(isSensitiveValue('sk-proj-abc1234567890'), true);
    assert.equal(isSensitiveValue('ghp_1234567890abcdef'), true);
    assert.equal(isSensitiveValue('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9'), true);
    assert.equal(isSensitiveValue('quarterly revenue dashboard'), false);
  });

  await test('Redaction: detects sensitive form elements & contenteditable fields', () => {
    const pwdInput = new FakeHTMLInputElement('password');
    assert.equal(isSensitiveElement(pwdInput as unknown as Element), true);

    const cardInput = new FakeHTMLInputElement('text', {autocomplete: 'cc-number'});
    assert.equal(isSensitiveElement(cardInput as unknown as Element), true);

    const secretEditable = new FakeHTMLElement('DIV', {'aria-label': 'API Secret Key'});
    secretEditable.isContentEditable = true;
    assert.equal(isSensitiveElement(secretEditable as unknown as Element), true);

    const searchInput = new FakeHTMLInputElement('search', {'aria-label': 'Search docs'});
    assert.equal(isSensitiveElement(searchInput as unknown as Element), false);

    const safePreview = getSafeInputPreview(
      searchInput as unknown as Element,
      'billing settings',
      true
    );
    assert.deepEqual(safePreview, {safeValue: 'billing settings', redacted: false});

    const redactedPreview = getSafeInputPreview(
      searchInput as unknown as Element,
      '4111-1111-1111-1111',
      true
    );
    assert.deepEqual(redactedPreview, {safeValue: undefined, redacted: true});
  });

  await test('Instruction Generator: produces natural copy for core browser interactions', () => {
    assert.equal(
      generateInstruction({
        actionType: 'click',
        url: 'https://app.example.com',
        pageTitle: 'Settings',
        timestamp: 1,
        elementLabel: 'Settings',
        elementType: 'button',
        elementSelector: 'button',
        containerContext: 'navigation menu',
        sensitiveDataRedacted: false,
      }),
      'Click "Settings" in the navigation menu.'
    );

    assert.equal(
      generateInstruction({
        actionType: 'input',
        url: 'https://app.example.com',
        pageTitle: 'Login',
        timestamp: 2,
        elementLabel: 'Password',
        elementType: 'password field',
        elementSelector: 'input[type="password"]',
        sensitiveDataRedacted: true,
      }),
      'Enter your password in the "Password" field (value redacted).'
    );

    assert.equal(
      generateInstruction({
        actionType: 'select',
        url: 'https://app.example.com',
        pageTitle: 'Billing',
        timestamp: 3,
        elementLabel: 'Currency',
        elementType: 'dropdown',
        elementSelector: 'select[name="currency"]',
        selectedOptionText: 'EUR',
        sensitiveDataRedacted: false,
      }),
      'Select "EUR" from the "Currency" dropdown.'
    );

    assert.equal(
      generateAutoGuideTitle('Invoice Settings | Acme Dashboard', 'https://app.acme.com/billing'),
      'Invoice Settings Workflow'
    );
  });

  await test('URL & HTML Security: blocks unsafe protocols and escapes HTML', () => {
    assert.equal(sanitizeExternalUrl('https://example.com/docs?q=1'), 'https://example.com/docs?q=1');
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(getWebsiteLabel('https://www.github.com/org/repo'), 'github.com');
    assert.equal(
      escapeHtml('<script>"test" & \'ok\'</script>'),
      '&lt;script&gt;&quot;test&quot; &amp; &#39;ok&#39;&lt;/script&gt;'
    );
  });

  await test('Markdown Export Builder: omits unsafe links and builds clipboard markdown cleanly', async () => {
    const guide = {
      id: 'g1',
      title: 'Test Guide',
      description: 'Verify workflow steps.',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      website: 'example.com',
      isFavourite: false,
      steps: [
        {
          id: 's1',
          guideId: 'g1',
          order: 1,
          actionType: 'click' as const,
          instruction: 'Click "Save".',
          notes: 'Double check settings first.',
          url: 'https://example.com/settings',
          pageTitle: 'Settings',
          timestamp: 1700000000000,
          elementLabel: 'Save',
          elementType: 'button',
          annotations: [],
          sensitiveDataRedacted: false,
        },
        {
          id: 's2',
          guideId: 'g1',
          order: 2,
          actionType: 'navigate' as const,
          instruction: 'Inspect malicious link.',
          url: 'javascript:alert(1)',
          pageTitle: 'Bad',
          timestamp: 1700000001000,
          elementLabel: 'Bad',
          elementType: 'page',
          annotations: [],
          sensitiveDataRedacted: false,
        },
      ],
    };

    const {markdown} = await buildMarkdownContent(guide, guide.steps, 'clipboard');
    assert.match(markdown, /^# Test Guide/);
    assert.match(markdown, /## 1\. Click "Save"\./);
    assert.match(markdown, /> Double check settings first\./);
    assert.ok(!markdown.includes('javascript:alert'), 'Unsafe URL must not appear in Markdown');
  });

  await test('Feedback Builder: validates anonymous Web3Forms keys, HTTPS webhooks, & payloads', () => {
    const draft = {
      category: 'feature' as const,
      rating: 5,
      title: 'Add keyboard shortcut cheatsheet',
      details: 'Would love a quick shortcut reference inside Settings.',
      includeEnvironment: true,
      environmentSummary: 'FlowCapture v1.0.0 · Chrome 131 · Win32',
    };

    const report = buildFeedbackReport(draft);
    assert.match(report, /Feature Idea: Add keyboard shortcut cheatsheet/);
    assert.match(report, /\*\*Rating:\*\* 5\/5/);
    assert.match(report, /Chrome 131/);

    const ghUrl = buildGitHubIssueUrl('https://github.com/acme/flowcapture/', draft);
    assert.ok(ghUrl && ghUrl.startsWith('https://github.com/acme/flowcapture/issues/new?'));
    assert.ok(ghUrl.includes('labels=enhancement'));
    assert.equal(buildGitHubIssueUrl('https://evil.example.com/acme/flowcapture', draft), null);

    // Web3Forms UUID key validation
    assert.equal(isValidWeb3FormsKey('12345678-1234-4234-8234-1234567890ab'), true);
    assert.equal(isValidWeb3FormsKey('someone@example.com'), false);
    assert.equal(isValidWeb3FormsKey('not-a-uuid'), false);

    // Webhook URL normalization & protocol security
    assert.equal(normalizeWebhookUrl('https://formspree.io/f/abcd1234'), 'https://formspree.io/f/abcd1234');
    assert.equal(normalizeWebhookUrl('http://insecure.example.com/hook'), null);
    assert.equal(normalizeWebhookUrl('javascript:alert(1)'), null);

    // Channel detection
    assert.equal(hasFeedbackChannelConfigured('', ''), false);
    assert.equal(hasFeedbackChannelConfigured('12345678-1234-4234-8234-1234567890ab', ''), true);
    assert.equal(hasFeedbackChannelConfigured('', 'https://discord.com/api/webhooks/123/abc'), true);

    // Structured JSON payload compatible with webhooks & Discord
    const payload = buildFeedbackJsonPayload(draft);
    assert.equal(payload.category, 'Feature Idea');
    assert.equal(payload.rating, 5);
    assert.equal(payload.summary, 'Add keyboard shortcut cheatsheet');
    assert.match(String(payload.message), /Feature Idea: Add keyboard shortcut cheatsheet/);
    assert.equal(payload.message, payload.content);
  });

  await test('MV3 Build & ZIP Artifact: verifies dist/ files and flowcapture-extension.zip integrity', async () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    const requiredFiles = [
      'manifest.json',
      'background.js',
      'content.js',
      'popup.js',
      'popup.html',
      'dashboard.html',
      'icons/icon16.png',
      'icons/icon32.png',
      'icons/icon48.png',
      'icons/icon128.png',
      'flowcapture-extension.zip',
    ];
    for (const rel of requiredFiles) {
      const full = path.join(distDir, rel);
      assert.ok(fs.existsSync(full), `Missing built extension artifact: dist/${rel}`);
    }

    const popupHtml = fs.readFileSync(path.join(distDir, 'popup.html'), 'utf8');
    assert.ok(popupHtml.includes('popup.js'), 'popup.html must load classic popup.js');
    assert.ok(!popupHtml.includes('type="module"'), 'popup.html should not depend on ESM chunks');

    const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.background?.service_worker, 'background.js');

    const zipBytes = fs.readFileSync(path.join(distDir, 'flowcapture-extension.zip'));
    assert.equal(zipBytes[0], 0x50);
    assert.equal(zipBytes[1], 0x4b);
    const loadedZip = await JSZip.loadAsync(zipBytes);
    assert.ok(loadedZip.file('manifest.json'), 'ZIP must contain manifest.json at root');
    assert.ok(loadedZip.file('background.js'), 'ZIP must contain background.js at root');
    assert.ok(loadedZip.file('content.js'), 'ZIP must contain content.js at root');
    assert.ok(loadedZip.file('popup.html'), 'ZIP must contain popup.html at root');
    assert.ok(loadedZip.file('popup.js'), 'ZIP must contain popup.js at root');
    assert.ok(!loadedZip.file('flowcapture-extension.zip'), 'ZIP must not embed itself');
  });

  console.log(`\nAll ${passed} tests passed.\n`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
