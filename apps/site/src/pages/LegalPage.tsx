import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

export function PrivacyPage() {
  return (
    <article className="py-12 md:py-16">
      <div className="site-container max-w-3xl flex flex-col gap-6">
        <header className="border-b border-border pb-6">
          <h1 className="text-3xl font-semibold md:text-4xl">SprintDM Privacy Policy</h1>
          <p className="mt-2 text-sm text-secondary">
            Effective Date: December 2026 — Domain: sprintdm.site — Contact:{' '}
            <a
              href="mailto:support@sprintdm.site"
              className="text-[var(--color-text-accent)] underline"
            >
              support@sprintdm.site
            </a>
          </p>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">1. Information We Collect</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">
            <li>
              <strong className="text-primary">Account &amp; Sign-In Data:</strong>{' '}
              When you create an account via email or Google Sign-In, we store your name, email address, Google subject ID (if used), and PBKDF2-SHA256 password hash (if email sign-up is used).
            </li>
            <li>
              <strong className="text-primary">Instagram Account Data:</strong>{' '}
              When you connect a Creator or Business Instagram account via Meta&apos;s official Instagram Login OAuth, we store your Instagram scoped user ID, username, account type, profile picture URL, and your OAuth access token encrypted at rest with AES-256-GCM.
            </li>
            <li>
              <strong className="text-primary">Creator Content &amp; Rules:</strong>{' '}
              Automation rules you configure (keywords, public reply templates, DM messages, link buttons), Link-in-Bio page configuration and links, and media uploaded temporarily for scheduled posts.
            </li>
            <li>
              <strong className="text-primary">Operational &amp; Analytics Data:</strong>{' '}
              Aggregated daily event counts (comments matched, DMs sent, Follow-Gate outcomes, Link-in-Bio clicks), recent automation activity logs (commenter username and matched trigger text), webhook deduplication keys, and hashed IP/email sign-in rate-limit records.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">2. How We Use Meta Permissions</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">
            <li>
              <code className="rounded bg-muted px-1.5 py-0.5 text-primary">instagram_business_basic</code> — Read your Instagram username, profile picture, account type, and media list for rule targeting.
            </li>
            <li>
              <code className="rounded bg-muted px-1.5 py-0.5 text-primary">instagram_business_manage_comments</code> — Receive comment webhooks and post public replies when a comment matches your rule.
            </li>
            <li>
              <code className="rounded bg-muted px-1.5 py-0.5 text-primary">instagram_business_manage_messages</code> — Receive story-reply / DM webhooks, verify follow status when Follow-Gate is enabled, and send automated DMs you configured.
            </li>
            <li>
              <code className="rounded bg-muted px-1.5 py-0.5 text-primary">instagram_business_content_publish</code> — Publish your scheduled image, Reel, or carousel posts at the time you choose.
            </li>
          </ul>
          <p className="text-sm leading-relaxed text-secondary">
            We never sell, rent, or use creator data or Instagram recipient data for advertising or third-party data brokerage.
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">3. Data Retention &amp; Deletion</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-secondary">
            <li>
              <strong className="text-primary">Scheduled Media:</strong>{' '}
              Uploaded images and videos are stored temporarily in encrypted cloud storage and automatically deleted once published or cancelled.
            </li>
            <li>
              <strong className="text-primary">Activity &amp; Dedup Logs:</strong>{' '}
              Automation activity logs are pruned after 30 days, webhook deduplication records after 7 days, and sign-in attempt logs after 30 days.
            </li>
            <li>
              <strong className="text-primary">Account Disconnect &amp; Deletion:</strong>{' '}
              Disconnecting an Instagram account in SprintDM immediately deletes its encrypted token, automation rules, scheduled posts and media, Link-in-Bio page, analytics, and activity logs. Removing SprintDM in Instagram &rarr; Apps and Websites triggers our Meta Deauthorize and Data Deletion callbacks to remove your Instagram data. You may also request full account deletion at{' '}
              <a
                href="mailto:support@sprintdm.site"
                className="text-[var(--color-text-accent)] underline"
              >
                support@sprintdm.site
              </a>
              .
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">4. Sub-Processors</h2>
          <p className="text-sm leading-relaxed text-secondary">
            SprintDM runs on global cloud hosting and storage infrastructure, integrates with Meta Platforms for official Instagram API delivery, uses Google Sign-In when selected, and processes optional Creator Unlimited payments via Dodo Payments.
          </p>
        </section>

        <footer className="border-t border-border pt-6 text-sm text-secondary">
          <Link to="/terms" className="text-[var(--color-text-accent)] underline">
            Read SprintDM Terms of Service
          </Link>
        </footer>
      </div>
    </article>
  );
}

export function TermsPage() {
  return (
    <article className="py-12 md:py-16">
      <div className="site-container max-w-3xl flex flex-col gap-6">
        <header className="border-b border-border pb-6">
          <h1 className="text-3xl font-semibold md:text-4xl">SprintDM Terms of Service</h1>
          <p className="mt-2 text-sm text-secondary">
            Effective Date: December 2026 — Domain: sprintdm.site — Contact:{' '}
            <a
              href="mailto:support@sprintdm.site"
              className="text-[var(--color-text-accent)] underline"
            >
              support@sprintdm.site
            </a>
          </p>
        </header>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-xl font-semibold">1. Eligibility &amp; Instagram Compliance</h2>
          <p className="text-sm leading-relaxed text-secondary">
            SprintDM provides comment-to-DM automation, story-reply automation, content scheduling, and Link-in-Bio pages for Instagram Professional (Creator and Business) accounts. By using SprintDM, you agree to comply with Meta&apos;s Platform Terms, Instagram Community Guidelines, and anti-spam rules. Automated DMs may only be triggered by genuine user actions (comments, story replies, or direct messages) and are rate-limited to protect account standing.
          </p>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-xl font-semibold">2. Plans &amp; Billing</h2>
          <p className="text-sm leading-relaxed text-secondary">
            The Free Starter plan includes 1 Instagram account, 2,500 automated DMs per month, and 15 scheduled posts per month. The optional Creator Unlimited plan is a one-time $29 payment processed by Dodo Payments, raising workspace limits to 3 Instagram accounts, unlimited DMs and scheduled posts, Follow-Gate verification, Any-Post triggers, custom bio accent colours, and extended analytics. Refunds or payment disputes revert the account to the Free Starter tier.
          </p>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-xl font-semibold">3. Acceptable Use</h2>
          <p className="text-sm leading-relaxed text-secondary">
            You are responsible for the messages, links, and media you configure or schedule through SprintDM. You may not use the service for unsolicited bulk messaging, phishing, malware distribution, harassment, or circumventing Meta platform limits.
          </p>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="text-xl font-semibold">4. Availability &amp; Liability</h2>
          <p className="text-sm leading-relaxed text-secondary">
            SprintDM depends on third-party platform APIs (including Meta Graph API and cloud hosting infrastructure) and is provided &quot;as is&quot; without warranty of uninterrupted availability. To the maximum extent permitted by law, SprintDM&apos;s total liability is limited to the fees you paid in the 12 months preceding a claim.
          </p>
        </section>

        <footer className="border-t border-border pt-6 text-sm text-secondary">
          <Link to="/privacy" className="text-[var(--color-text-accent)] underline">
            Read SprintDM Privacy Policy
          </Link>
        </footer>
      </div>
    </article>
  );
}

export function DeletionStatusPage() {
  const { search } = useLocation();
  const code = new URLSearchParams(search).get('code')?.trim() || '';
  const [statusState, setStatusState] = useState<{
    loading: boolean;
    status: 'completed' | 'pending' | 'not_found' | 'idle' | 'error';
    completedAt?: string | null;
  }>(() => ({
    loading: Boolean(code),
    status: code ? 'pending' : 'idle',
  }));

  useEffect(() => {
    if (!code) {
      setStatusState({ loading: false, status: 'idle' });
      return;
    }
    let cancelled = false;
    fetch(
      `https://api.sprintdm.site/deletion-status?code=${encodeURIComponent(code)}&format=json`,
      { headers: { Accept: 'application/json' } },
    )
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) {
          setStatusState({ loading: false, status: 'not_found' });
          return;
        }
        if (!res.ok) {
          setStatusState({ loading: false, status: 'error' });
          return;
        }
        const data = (await res.json()) as {
          status?: 'completed' | 'pending' | 'not_found';
          completed_at?: string | null;
        };
        setStatusState({
          loading: false,
          status:
            data.status === 'completed'
              ? 'completed'
              : data.status === 'pending'
                ? 'pending'
                : 'not_found',
          completedAt: data.completed_at ?? null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatusState({ loading: false, status: 'error' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  return (
    <article className="py-12 md:py-16">
      <div className="site-container max-w-3xl flex flex-col gap-6">
        <header className="border-b border-border pb-6">
          <h1 className="text-3xl font-semibold md:text-4xl">Data Deletion Request Status</h1>
          <p className="mt-2 text-sm text-secondary">
            Domain: sprintdm.site — Contact:{' '}
            <a
              href="mailto:support@sprintdm.site"
              className="text-[var(--color-text-accent)] underline"
            >
              support@sprintdm.site
            </a>
          </p>
        </header>

        <section className="rounded-xl border border-border bg-card p-6 flex flex-col gap-3">
          {statusState.loading && (
            <>
              <h2 className="text-lg font-semibold">Checking Deletion Status...</h2>
              <p className="text-sm leading-relaxed text-secondary">
                Verifying confirmation code{' '}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">{code}</code>.
              </p>
            </>
          )}
          {!statusState.loading && statusState.status === 'completed' && (
            <>
              <h2 className="text-lg font-semibold">Deletion Completed</h2>
              <p className="text-sm leading-relaxed text-secondary">
                All encrypted OAuth tokens, automation rules, scheduled posts and temporary media, Link-in-Bio settings, analytics, and activity logs associated with this request have been deleted.
              </p>
              <p className="text-sm text-primary">
                Confirmation code:{' '}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">{code}</code>
              </p>
              {statusState.completedAt && (
                <p className="text-sm text-secondary">
                  Completed at:{' '}
                  <code className="rounded bg-muted px-2 py-0.5 font-mono">
                    {statusState.completedAt}
                  </code>
                </p>
              )}
            </>
          )}
          {!statusState.loading && statusState.status === 'pending' && (
            <>
              <h2 className="text-lg font-semibold">Deletion In Progress</h2>
              <p className="text-sm leading-relaxed text-secondary">
                Your data deletion request{' '}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">{code}</code>{' '}
                is currently being processed.
              </p>
            </>
          )}
          {!statusState.loading && statusState.status === 'not_found' && (
            <>
              <h2 className="text-lg font-semibold">Request Not Found</h2>
              <p className="text-sm leading-relaxed text-secondary">
                No Instagram data deletion request matches confirmation code{' '}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">{code}</code>.
              </p>
            </>
          )}
          {!statusState.loading && statusState.status === 'error' && (
            <>
              <h2 className="text-lg font-semibold">Unable to Check Status</h2>
              <p className="text-sm leading-relaxed text-secondary">
                We could not reach the status service right now. Please try again in a moment or email support with confirmation code{' '}
                <code className="rounded bg-muted px-2 py-0.5 font-mono">{code}</code>.
              </p>
            </>
          )}
          {!statusState.loading && statusState.status === 'idle' && (
            <>
              <h2 className="text-lg font-semibold">How Data Deletion Works</h2>
              <p className="text-sm leading-relaxed text-secondary">
                No confirmation code was provided in this link. When you remove SprintDM in Instagram &rarr; Apps and Websites or disconnect your account inside the dashboard, SprintDM immediately deletes your Instagram data and issues a verifiable confirmation code.
              </p>
            </>
          )}
          <p className="text-sm text-secondary">
            For additional assistance or full account deletion, email{' '}
            <a
              href="mailto:support@sprintdm.site"
              className="text-[var(--color-text-accent)] underline"
            >
              support@sprintdm.site
            </a>
            .
          </p>
        </section>

        <footer className="border-t border-border pt-6 text-sm text-secondary flex gap-6">
          <Link to="/privacy" className="text-[var(--color-text-accent)] underline">
            Privacy Policy
          </Link>
          <Link to="/terms" className="text-[var(--color-text-accent)] underline">
            Terms of Service
          </Link>
        </footer>
      </div>
    </article>
  );
}
