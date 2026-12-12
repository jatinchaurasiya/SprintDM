import { useState } from 'react';
import { Check, Crown } from 'lucide-react';
import { apiFetch, type AuthMeResponse } from '../lib/api';

export function BillingPage({ me }: { me: AuthMeResponse }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout() {
    setLoading(true);
    setError(null);
    try {
      const { checkoutUrl } = await apiFetch<{ checkoutUrl: string }>(
        '/api/billing/checkout',
        { method: 'POST' },
      );
      window.location.href = checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start checkout');
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Plans & Billing</h1>
        <p className="text-sm text-zinc-400">
          Stop paying \$15–\$100/month. Own your Instagram automation.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-6 flex flex-col justify-between">
          <div>
            <div className="text-sm font-semibold text-zinc-400">Free Starter</div>
            <div className="text-4xl font-bold mt-2">\$0</div>
            <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> 1 Instagram Account
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> 2,500 Automated DMs / month
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> 15 Scheduled Posts / month
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400" /> Story Reactions & Basic Link-in-Bio
              </li>
            </ul>
          </div>
          <div className="mt-6 pt-4 border-t border-zinc-800 text-xs text-zinc-400">
            {me.user.plan === 'free' ? 'Current active plan' : 'Included'}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-violet-950/50 to-zinc-900 border border-violet-500/40 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-violet-300">
                Creator Unlimited
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-violet-600/20 border border-violet-500/40 text-xs text-violet-200">
                Most Popular
              </span>
            </div>
            <div className="text-4xl font-bold mt-2">
              \$29 <span className="text-sm font-normal text-zinc-400">one-time</span>
            </div>
            <ul className="mt-6 space-y-2.5 text-sm text-zinc-200">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-violet-400" /> Up to 3 Instagram Accounts
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-violet-400" /> Unlimited Automated DMs & Scheduled Posts
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-violet-400" /> 2-Step Follow-Gate (Followers only)
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-violet-400" /> Any-Post Global Reel Triggers
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-violet-400" /> Custom Bio Theme + Full Analytics + No Branding
              </li>
            </ul>
          </div>

          {me.user.plan === 'lifetime' ? (
            <div className="mt-6 py-3 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-center text-sm font-semibold text-emerald-300">
              <Crown className="w-4 h-4 inline mr-1.5" />
              Active on Your Account
            </div>
          ) : (
            <button
              onClick={() => void handleCheckout()}
              disabled={loading}
              className="mt-6 w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 font-semibold text-sm text-white shadow-lg shadow-violet-600/25"
            >
              {loading ? 'Redirecting to Dodo Checkout...' : 'Upgrade Now for $29'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
