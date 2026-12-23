// The privacy policy and terms of service. scripts/build-content.mjs puts them in the
// shared page shell, so they always match the rest of the site.
//
// When the wording changes, change `meta` (what the reader sees) and `updated`
// (sitemap and structured data) together. A change to the design alone moves neither.

export const PRIVACY = {
  path: "/privacy.html",
  h1: "Privacy Policy",
  description: "How The Income Tracker handles your data: it stays on your device unless you sign in to sync, with no bank credentials and no data sales. Plain-English policy.",
  published: "2025-06-01",
  updated: "2026-12-23",
  meta: "Effective date: June 1, 2025 &nbsp;·&nbsp; Last updated: December 23, 2026",
  body: `      <p>The Income Tracker ("we", "our", or "us") is committed to protecting your privacy. This policy covers the website and web app at theincometracker.com and the Income Tracker iPhone app. It explains what information we collect, how we use it, and your rights.</p>

      <h2>1. Information We Collect</h2>
      <p>We collect only what is necessary to operate the service:</p>
      <ul>
        <li><strong>Account data</strong> — signing in is optional. If you sign in with Apple, Google or email, we receive your email address (and, from Google, your name and profile picture). If you use Sign in with Apple's "Hide My Email", we receive only Apple's private relay address.</li>
        <li><strong>Financial ledger data</strong> — the income, expense, account, debt and savings entries you create or import. This data is stored on your device (in your browser on the web, or in the app's storage on iPhone) and, if you are signed in, synced to our cloud database (Supabase) so you can access it across devices.</li>
        <li><strong>Usage data</strong> — standard server logs including IP address, browser type and page requests. The web app may send anonymous usage events (for example "an entry was added") to PostHog to help us improve the product; these never include amounts, merchants, categories or balances, and are not sent if your browser has Do Not Track turned on. The iPhone app does not include any analytics.</li>
      </ul>

      <h2>2. How We Use Your Information</h2>
      <ul>
        <li>To provide and operate The Income Tracker service.</li>
        <li>To sync your ledger across your devices when you are signed in.</li>
        <li>To respond to support requests.</li>
        <li>We do <strong>not</strong> sell, rent, or share your personal data with third parties for marketing purposes, and we do not track you across other apps or websites.</li>
      </ul>

      <h2>3. Data Storage</h2>
      <p>Ledger data for signed-in users is stored in a Supabase (PostgreSQL) database hosted in the United Kingdom (London). We moved there on December 23, 2026 from a database in the United States, where a backup copy from before the move is kept for a short time and then deleted. Data is protected by row-level security policies so only you can access your records. If you do not sign in, your data stays entirely on your device — in your browser's <code>localStorage</code> on the web, or in the app's on-device storage on iPhone — and never leaves it.</p>
      <p>On iPhone, Face ID is used only by iOS to unlock the app; we never receive your face data. The Home Screen widgets read a summary of your ledger from storage shared on your device with the app.</p>

      <h2>4. Third-Party Services</h2>
      <ul>
        <li><strong>Sign in with Apple and Google sign-in</strong> — used for sign-in only. We do not access your iCloud, Google Drive, Gmail or any other Apple or Google data.</li>
        <li><strong>Supabase</strong> — our backend database and authentication provider.</li>
        <li><strong>Vercel</strong> — our website hosting platform.</li>
        <li><strong>PostHog</strong> — anonymous product usage events from the web app, as described above.</li>
        <li><strong>Anthropic</strong> — when you are signed in to the web app and import transactions it can't categorise on its own, the bank descriptions of those rows (not amounts, dates or balances) are sent to Anthropic's Claude model to suggest a category.</li>
      </ul>

      <h2>5. Cookies and Local Storage</h2>
      <p>On the web we use browser <code>localStorage</code> to store your ledger locally and an authentication session set by Supabase when you sign in. On iPhone, your sign-in session is kept in the iOS Keychain. We do not use advertising cookies or cross-site tracking.</p>

      <h2>6. Data Retention and Deleting Your Account</h2>
      <p>Your cloud data is kept for as long as your account exists. You can delete your account and all of its cloud data at any time:</p>
      <ul>
        <li><strong>In the iPhone app</strong> — open Settings, then tap <em>Delete account</em>. Your account, cloud ledger and any connected bank-feed records are deleted immediately.</li>
        <li><strong>By email</strong> — write to us at the address below and we will delete your account within 30 days.</li>
      </ul>
      <p>Data stored only on your device is removed when you clear it in the app, clear your browser data, or delete the iPhone app. Feedback you have sent us is kept but is no longer linked to your account.</p>

      <h2>7. Children's Privacy</h2>
      <p>The Income Tracker is not directed at children under 13. We do not knowingly collect personal information from children under 13. If you believe a child has provided us with personal information, please contact us and we will delete it promptly.</p>

      <h2>8. Your Rights</h2>
      <p>Depending on your jurisdiction (including under UK and EU GDPR) you may have rights to access, correct, export, or delete your personal data. You can export your ledger at any time from Settings, and delete your account as described above. To exercise any other right, contact us at the address below.</p>

      <h2>9. Changes to This Policy</h2>
      <p>We may update this policy from time to time. When we do we will update the "last updated" date above. Continued use of the service after changes constitutes acceptance of the updated policy.</p>

      <h2>10. Contact</h2>
      <p>Questions about this policy? Email us at <a href="mailto:hello@theincometracker.com">hello@theincometracker.com</a>, or <a href="/#feedback">contact us here</a>.</p>`,
};

export const TERMS = {
  path: "/tos.html",
  h1: "Terms of Service",
  description: "The terms for using The Income Tracker, the free UK income and expense tracker. Plain English, no surprises.",
  published: "2025-06-01",
  updated: "2026-10-12",
  meta: "Effective date: June 1, 2025 &nbsp;·&nbsp; Last updated: October 12, 2026",
  body: `      <p>These Terms of Service ("Terms") govern your use of The Income Tracker at <a href="https://www.theincometracker.com">theincometracker.com</a> (the "Service"), operated by The Income Tracker ("we", "us", or "our"). By using the Service you agree to these Terms.</p>

      <h2>1. Eligibility</h2>
      <p>You must be at least 13 years old to use the Service. By using the Service you represent that you meet this requirement.</p>

      <h2>2. Your Account</h2>
      <ul>
        <li>You may use The Income Tracker without an account; your data is stored locally in your browser.</li>
        <li>If you sign in with Google, you are responsible for maintaining the security of that account.</li>
        <li>You are responsible for all activity that occurs under your account.</li>
        <li>You must not share your account credentials with others.</li>
      </ul>

      <h2>3. Acceptable Use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Use the Service for any unlawful purpose or in violation of any regulations.</li>
        <li>Attempt to gain unauthorised access to any part of the Service or its infrastructure.</li>
        <li>Upload or transmit malicious code, viruses, or any content intended to disrupt the Service.</li>
        <li>Reverse engineer, decompile, or otherwise attempt to extract the source code of the Service.</li>
        <li>Use the Service to store or process sensitive personal data of third parties without their consent.</li>
      </ul>

      <h2>4. Your Data</h2>
      <p>You own your financial data. We process it solely to operate the Service. You may export your data at any time using the export function in the app, and you may request deletion of your account and data at any time. See our <a href="/privacy.html">Privacy Policy</a> for full details.</p>

      <h2>5. No Financial Advice</h2>
      <p>The Income Tracker is a personal budgeting tool only. Nothing in the Service constitutes financial, investment, tax, or legal advice. You should consult a qualified professional before making financial decisions.</p>

      <h2>6. Service Availability</h2>
      <p>We aim to keep the Service available at all times but we do not guarantee uninterrupted access. We may modify, suspend, or discontinue the Service (or any part of it) at any time with reasonable notice where possible. The local-first nature of the app means your data remains accessible in your browser even when the Service is unavailable.</p>

      <h2>7. Intellectual Property</h2>
      <p>The source code of the Service is open source and released under the <a href="https://github.com/atulghandhi/income-tracker/blob/main/LICENSE" rel="noopener">MIT License</a>. You may use, copy, modify, and distribute it under the terms of that licence. The licence does not grant any right to use the name "The Income Tracker", our logo, or our domain to identify a product or service of your own.</p>

      <h2>8. Disclaimer of Warranties</h2>
      <p>The Service is provided "as is" and "as available" without warranties of any kind, express or implied, including but not limited to merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the Service will be error-free or that any defects will be corrected.</p>

      <h2>9. Limitation of Liability</h2>
      <p>To the fullest extent permitted by law, we shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or related to your use of the Service, even if we have been advised of the possibility of such damages. Our total liability for any claim arising out of these Terms or the Service shall not exceed the amount you paid us in the 12 months preceding the claim (or $10 if you have paid nothing).</p>

      <h2>10. Indemnification</h2>
      <p>You agree to indemnify and hold us harmless from any claims, damages, losses, and expenses (including reasonable legal fees) arising from your use of the Service or your violation of these Terms.</p>

      <h2>11. Changes to These Terms</h2>
      <p>We may update these Terms from time to time. When we do, we will update the "last updated" date above. Material changes will be notified via the Service where reasonably practicable. Continued use after changes constitutes acceptance of the updated Terms.</p>

      <h2>12. Governing Law</h2>
      <p>These Terms are governed by the laws of the State of California, United States, without regard to its conflict of law provisions. Any disputes shall be resolved in the courts of San Francisco County, California.</p>

      <h2>13. Contact</h2>
      <p>Questions about these Terms? Email us at <a href="mailto:hello@theincometracker.com">hello@theincometracker.com</a>, or <a href="/#feedback">contact us here</a>.</p>`,
};
