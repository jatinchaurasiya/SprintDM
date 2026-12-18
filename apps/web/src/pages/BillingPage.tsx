import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { apiFetch, type AuthMeResponse } from '../lib/api';

const FREE_FEATURES = [
  '1 Instagram account',
  '2,500 automated DMs a month',
  '15 scheduled posts a month',
  'Specific, Next upload, & Every post, Story and Reel rules',
  'All Link-in-Bio templates',
];

const UNLIMITED_FEATURES = [
  'Up to 3 Instagram accounts',
  'Unlimited DMs and scheduled posts',
  'Follow-Gate check before a link is sent',
  'Up to 10 public reply variations',
  'Custom Link-in-Bio colours',
  'No SprintDm footer on DMs',
  '30-day and 90-day analytics views',
];

export function BillingPage({ me }: { me: AuthMeResponse }) {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  useEffect(() => {
    if (searchParams.get('success') === '1') {
      setPaymentConfirmed(true);
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
      searchParams.delete('success');
      setSearchParams(searchParams, { replace: true });
    }
  }, [qc, searchParams, setSearchParams]);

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
    <VStack gap={6}>
      <VStack gap={1}>
        <Heading level={1}>Plans & Billing</Heading>
        <Text type="supporting" color="secondary">
          Creator Unlimited is a one-time $29 payment. Free stays free.
        </Text>
      </VStack>

      {paymentConfirmed && (
        <Banner
          status="success"
          title="Payment received"
          description={
            me.user.plan === 'lifetime'
              ? 'Creator Unlimited is active on your account.'
              : 'Confirming your payment — your plan limits will update automatically in a moment.'
          }
          isDismissable
          onDismiss={() => setPaymentConfirmed(false)}
        />
      )}

      {error && (
        <Banner
          status="error"
          role="alert"
          title="Checkout unavailable"
          description={error}
        />
      )}

      <Grid columns={{ minWidth: 280, max: 2 }} gap={6}>
        <Card padding={6}>
          <VStack gap={5} height="100%" justify="between">
            <VStack gap={4}>
              <HStack justify="between" align="center">
                <Text type="label" color="secondary" weight="medium">
                  Free Starter
                </Text>
                {me.user.plan === 'free' && (
                  <Badge variant="neutral" label="Current plan" />
                )}
              </HStack>

              <Text type="display-1" weight="semibold" hasTabularNumbers>
                $0
              </Text>

              <Divider />

              <VStack gap={2}>
                {FREE_FEATURES.map((item) => (
                  <HStack key={item} gap={2} align="center">
                    <Check size={16} strokeWidth={1.5} className="shrink-0 opacity-75" />
                    <Text type="body" color="secondary">
                      {item}
                    </Text>
                  </HStack>
                ))}
              </VStack>
            </VStack>

            <VStack gap={3}>
              <Divider />
              <Text type="supporting" color="secondary">
                {me.user.plan === 'free'
                  ? 'Active on this workspace'
                  : 'Included with your account'}
              </Text>
            </VStack>
          </VStack>
        </Card>

        <Card padding={6}>
          <VStack gap={5} height="100%" justify="between">
            <VStack gap={4}>
              <HStack justify="between" align="center">
                <Text type="label" color="accent" weight="semibold">
                  Creator Unlimited
                </Text>
                <Badge variant="purple" label="One-time" />
              </HStack>

              <HStack gap={2} align="center">
                <Text type="display-1" weight="semibold" hasTabularNumbers>
                  $29
                </Text>
                <Text type="supporting" color="secondary">
                  one-time payment
                </Text>
              </HStack>

              <Divider />

              <VStack gap={2}>
                {UNLIMITED_FEATURES.map((item) => (
                  <HStack key={item} gap={2} align="center">
                    <Check size={16} strokeWidth={1.5} className="text-brand-600 shrink-0" />
                    <Text type="body">{item}</Text>
                  </HStack>
                ))}
              </VStack>
            </VStack>

            <VStack gap={3}>
              <Divider />
              {me.user.plan === 'lifetime' ? (
                <Banner
                  status="success"
                  title="Creator Unlimited active"
                  description="All limits are raised on this account: more accounts, Follow-Gate rules and longer analytics."
                />
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  width="100%"
                  isLoading={loading}
                  label="Upgrade for $29"
                  onClick={() => void handleCheckout()}
                />
              )}
            </VStack>
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}
