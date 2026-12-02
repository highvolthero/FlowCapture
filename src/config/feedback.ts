/**
 * Public distribution config for 100% anonymous user feedback.
 *
 * Easiest setup (10 seconds, zero account/backend needed, email stays private):
 * 1. Go to https://web3forms.com, enter your email once, and click "Create Access Key".
 * 2. Paste your public Access Key UUID below before running `npm run build`.
 *    Submissions go straight to your inbox without ever exposing your email address.
 */
export const DEFAULT_WEB3FORMS_ACCESS_KEY = '9bcbf36a-d8cf-4a79-b4f4-00b7c4555f8b';

/**
 * Optional alternative: paste any Formspree URL (https://formspree.io/f/...),
 * Discord webhook URL, or custom HTTPS endpoint if you prefer not to use Web3Forms.
 */
export const DEFAULT_FEEDBACK_WEBHOOK_URL = '';

/**
 * Optional public GitHub repository URL for "GitHub Issue" links inside the Feedback modal.
 */
export const DEFAULT_GITHUB_REPO_URL = 'https://github.com/highvolthero/FlowCapture';
