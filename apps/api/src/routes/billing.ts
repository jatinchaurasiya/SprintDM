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
