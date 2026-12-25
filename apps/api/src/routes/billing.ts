import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { HonoVariables } from '../adapters/types.js';
import { users } from '../db/schema.js';
import { requireAuth } from '../lib/session.js';

export const billingRoutes = new Hono<{ Variables: HonoVariables }>();

billingRoutes.use('*', requireAuth);

billingRoutes.post('/checkout', async (c) => {
  const userId = c.get('userId')!;
  const config = c.get('config');

  const [user] = await c
    .get('db')
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return c.json({ error: 'User not found' }, 404);
  if (user.plan === 'lifetime') {
    return c.json({ error: 'Account already has Creator Unlimited plan' }, 400);
  }
  if (config.dodoApiKey && config.dodoProductIdLifetime) {
    const dodoApiBase = config.dodoCheckoutUrl.includes('test.')
      ? 'https://test.dodopayments.com'
      : 'https://live.dodopayments.com';
    const res = await fetch(`${dodoApiBase}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.dodoApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_cart: [{ product_id: config.dodoProductIdLifetime, quantity: 1 }],
        ...(user.email || user.name
          ? {
              customer: {
                ...(user.email ? { email: user.email } : {}),
                ...(user.name ? { name: user.name } : {}),
              },
            }
          : {}),
        metadata: { user_id: userId },
        return_url: `${config.appUrl}/billing?success=1`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return c.json({ error: 'Unable to create checkout session' }, 502);
    }
    const data = (await res.json()) as { checkout_url?: string };
    if (!data.checkout_url) {
      return c.json({ error: 'Checkout session missing URL' }, 502);
    }
    return c.json({ checkoutUrl: data.checkout_url });
  }

  if (!config.dodoCheckoutUrl) {
    return c.json({ error: 'Dodo Payments checkout URL is not configured' }, 500);
  }

  const checkout = new URL(config.dodoCheckoutUrl);
  checkout.searchParams.set('metadata_user_id', userId);
  if (user.email) {
    checkout.searchParams.set('email', user.email);
  }
  checkout.searchParams.set('redirect_url', `${config.appUrl}/billing?success=1`);

  return c.json({ checkoutUrl: checkout.toString() });
});
