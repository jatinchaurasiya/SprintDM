import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Instagram } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Table } from '@astryxdesign/core/Table';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Link } from '@astryxdesign/core/Link';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';
import { Notice } from '../components/Notice';
import { QueryError } from '../components/QueryError';

interface AnalyticsResponse {
  totals: {
    commentsMatched: number;
    dmsSent: number;
    followGatePrompts: number;
    followGatePassed: number;
    linkClicks: number;
  };
  recentLogs: Array<{
    id: string;
    eventType: string;
    commenterUsername: string | null;
    triggerText: string | null;
    status: string;
    errorDetail: string | null;
    createdAt: number;
  }>;
}

const EVENT_LABELS: Record<string, string> = {
  comment_dm: 'Comment reply',
  story_dm: 'Story reply',
  dm_keyword: 'DM keyword',
  follow_gate_pass: 'Follow-Gate pass',
  follow_gate_fail: 'Follow-Gate not passed',
  error: 'Error',
};

function formatStatus(status: string): {
  variant: 'success' | 'warning' | 'error' | 'neutral';
  label: string;
} {
  if (status === 'sent') return { variant: 'success', label: 'Sent' };
  if (status === 'waiting_follow')
    return { variant: 'warning', label: 'Waiting for follow' };
  if (status === 'failed') return { variant: 'error', label: 'Failed' };
  return { variant: 'neutral', label: status };
}

function getActiveDmDisabledError(
  logs: AnalyticsResponse['recentLogs'] | undefined,
) {
  if (!logs?.length) return null;
  let latestBlocked: AnalyticsResponse['recentLogs'][number] | null = null;
  for (const log of logs) {
    const isDmBlocked =
      log.status === 'failed' &&
      (log.errorDetail?.includes('Allow access to messages') ||
        log.errorDetail?.includes('disabled access to Instagram Direct Messaging'));
    if (isDmBlocked && (!latestBlocked || log.createdAt > latestBlocked.createdAt)) {
      latestBlocked = log;
    }
  }
  if (!latestBlocked) return null;

  // Clear automatically once a newer DM dispatch succeeds.
  const hasNewerSuccess = logs.some(
    (log) =>
      log.createdAt > latestBlocked.createdAt &&
      (log.status === 'sent' ||
        log.status === 'waiting_email' ||
        log.status === 'waiting_follow'),
  );
  return hasNewerSuccess ? null : latestBlocked;
}

export function DashboardPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['analytics', selectedAccountId, 7],
    queryFn: () =>
      apiFetch<AnalyticsResponse>(
        `/api/analytics?igAccountId=${encodeURIComponent(selectedAccountId)}&days=7`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [dismissedWarningKey, setDismissedWarningKey] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const oauthErr = params.get('error');
    if (connected) {
      setBanner({
        type: 'success',
        text: `Connected Instagram account @${connected}.`,
      });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (oauthErr) {
      setBanner({ type: 'error', text: oauthErr });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const activeAccount = me.igAccounts.find((a) => a.id === selectedAccountId);
  const dmLimit = me.limits.monthlyDmLimit;
  const igDmDisabledError = getActiveDmDisabledError(data?.recentLogs);
  const dmWarningStorageKey = igDmDisabledError
    ? `sprintdm:dm-blocked-dismissed:${selectedAccountId}:${igDmDisabledError.id}`
    : null;
  const isDmWarningDismissed =
    Boolean(dmWarningStorageKey) &&
    (dismissedWarningKey === dmWarningStorageKey ||
      (typeof window !== 'undefined' &&
        window.localStorage.getItem(dmWarningStorageKey!) === '1'));

  const stats = [
    {
      label: 'DMs sent',
      value: data?.totals.dmsSent ?? 0,
      note: `${(data?.totals.commentsMatched ?? 0).toLocaleString()} comments matched`,
    },
    {
      label: 'Follow-Gate passes',
      value: data?.totals.followGatePassed ?? 0,
      note: `from ${data?.totals.followGatePrompts ?? 0} prompts`,
    },
    {
      label: 'Link-in-Bio clicks',
      value: data?.totals.linkClicks ?? 0,
      note: null,
    },
  ];

  return (
    <VStack gap={6}>
      {igDmDisabledError && !isDmWarningDismissed && dmWarningStorageKey && (
        <Notice
          tone="warning"
          title="Instagram blocked an automated DM"
          description="In the Instagram app, open Settings and activity, then Messages and story replies, then Message controls, then Connected tools. Turn on Allow access to messages."
          onDismiss={() => {
            window.localStorage.setItem(dmWarningStorageKey, '1');
            setDismissedWarningKey(dmWarningStorageKey);
          }}
        />
      )}

      {banner && (
        <Banner
          status={banner.type === 'success' ? 'success' : 'error'}
          role={banner.type === 'error' ? 'alert' : undefined}
          title={banner.type === 'success' ? 'Instagram connected' : 'Connection error'}
          description={banner.text}
          isDismissable
          onDismiss={() => setBanner(null)}
        />
      )}

      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Dashboard</Heading>
          <Text type="supporting" color="secondary">
            {activeAccount
              ? `Activity for @${activeAccount.username}`
              : 'Connect an Instagram Creator or Business account to begin'}
          </Text>
        </VStack>
        <Button
          variant="primary"
          size="md"
          icon={<Plus size={16} strokeWidth={1.5} />}
          label="New automation rule"
          href="/automations?new=1"
        />
      </HStack>

      {me.igAccounts.length === 0 && (
        <Card padding={6}>
          <HStack justify="between" align="center" wrap="wrap" gap={4}>
            <HStack gap={4} align="center">
              <BrandLogo variant="app-icon" size={48} />
              <VStack gap={1}>
                <Heading level={2}>Connect your Instagram account</Heading>
                <Text type="supporting" color="secondary">
                  Sign in with Instagram. A Facebook Page is not required.
                </Text>
              </VStack>
            </HStack>
            <Button
              variant="primary"
              size="lg"
              icon={<Instagram size={16} strokeWidth={1.5} />}
              label="Connect Instagram"
              href={`${API_BASE}/api/ig/connect`}
            />
          </HStack>
        </Card>
      )}

      {me.user.plan === 'free' && dmLimit !== null && me.igAccounts.length > 0 && (
        <Card padding={5}>
          <VStack gap={3}>
            <HStack justify="between" align="center" wrap="wrap" gap={2}>
              <Text type="label" weight="medium">
                Monthly DM quota ({me.monthlyUsage.monthKey})
              </Text>
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {me.monthlyUsage.dmsSent.toLocaleString()} / {dmLimit.toLocaleString()} DMs
              </Text>
            </HStack>
            <ProgressBar
              label="Monthly DM usage"
              isLabelHidden
              value={me.monthlyUsage.dmsSent}
              max={dmLimit}
            />
            <HStack justify="between" align="center" wrap="wrap" gap={2}>
              <Text type="supporting" color="secondary" hasTabularNumbers>
                Scheduled posts: {me.monthlyUsage.postsScheduled} / 15 this month
              </Text>
              <Link href="/billing">
                <Text type="label" color="accent" weight="medium">
                  Creator Unlimited, $29 one-time
                </Text>
              </Link>
            </HStack>
          </VStack>
        </Card>
      )}

      {me.igAccounts.length > 0 && (
        <Card padding={5}>
          <VStack gap={4}>
            <Text type="label" color="secondary">
              Last 7 days
            </Text>
            <Grid columns={{ minWidth: 180, max: 3 }} gap={4}>
              {stats.map((stat, idx) => (
                <VStack
                  key={stat.label}
                  gap={1}
                  className={
                    idx > 0 ? 'border-border sm:border-s sm:ps-4' : undefined
                  }
                >
                  <Text type="label" color="secondary">
                    {stat.label}
                  </Text>
                  <Text type="display-2" weight="medium" hasTabularNumbers>
                    {stat.value.toLocaleString()}
                  </Text>
                  {stat.note && (
                    <Text type="supporting" color="secondary">
                      {stat.note}
                    </Text>
                  )}
                </VStack>
              ))}
            </Grid>
          </VStack>
        </Card>
      )}

      <Card padding={5}>
        <VStack gap={4}>
          <HStack justify="between" align="center">
            <Heading level={2}>Recent activity</Heading>
            {data?.recentLogs?.length ? (
              <Link href="/analytics">
                <Text type="label" color="accent" weight="medium">
                  View analytics
                </Text>
              </Link>
            ) : null}
          </HStack>

          {isLoading && selectedAccountId ? (
            <VStack gap={3}>
              <Skeleton height={44} />
              <Skeleton height={44} index={1} />
              <Skeleton height={44} index={2} />
            </VStack>
          ) : isError ? (
            <QueryError
              title="Unable to load recent activity"
              onRetry={() => void refetch()}
            />
          ) : !data?.recentLogs?.length ? (
            <EmptyState
              isCompact
              title="No automation events yet"
              description="Create a rule and SprintDm will reply to matching comments and story replies."
              actions={
                <Button
                  variant="primary"
                  size="md"
                  label="Create a rule"
                  href="/automations?new=1"
                />
              }
            />
          ) : (
            <Table
              data={data.recentLogs.slice(0, 10)}
              idKey="id"
              density="balanced"
              hasHover
              columns={[
                {
                  key: 'account',
                  header: 'Recipient',
                  renderCell: (row) => (
                    <VStack gap={0.5}>
                      <Text weight="medium">
                        {row.commenterUsername ? `@${row.commenterUsername}` : 'Instagram user'}
                      </Text>
                      {row.triggerText && (
                        <Text type="supporting" color="secondary" maxLines={1}>
                          {row.triggerText}
                        </Text>
                      )}
                      {row.errorDetail && (
                        <Text type="supporting" color="secondary" maxLines={2}>
                          {row.errorDetail}
                        </Text>
                      )}
                    </VStack>
                  ),
                },
                {
                  key: 'eventType',
                  header: 'Trigger',
                  renderCell: (row) => (
                    <Text type="supporting" color="secondary">
                      {EVENT_LABELS[row.eventType] ?? row.eventType}
                    </Text>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  renderCell: (row) => {
                    const st = formatStatus(row.status);
                    return (
                      <HStack gap={2} align="center">
                        <StatusDot variant={st.variant} label={st.label} />
                        <Text type="supporting">{st.label}</Text>
                      </HStack>
                    );
                  },
                },
                {
                  key: 'createdAt',
                  header: 'Time',
                  align: 'end',
                  renderCell: (row) => (
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {new Date(row.createdAt).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  ),
                },
              ]}
            />
          )}
        </VStack>
      </Card>
    </VStack>
  );
}
