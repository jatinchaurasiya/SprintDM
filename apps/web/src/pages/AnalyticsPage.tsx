import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Selector } from '@astryxdesign/core/Selector';
import { Table } from '@astryxdesign/core/Table';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { apiFetch, type AuthMeResponse } from '../lib/api';

interface AnalyticsPayload {
  days: number;
  maxDays: number;
  totals: {
    commentsMatched: number;
    dmsSent: number;
    followGatePrompts: number;
    followGatePassed: number;
    linkClicks: number;
  };
  daily: Array<{
    date: string;
    ruleId: string;
    commentsMatched: number;
    dmsSent: number;
    followGatePassed: number;
    linkClicks: number;
  }>;
}

interface RuleSummary {
  id: string;
  name: string;
}

export function AnalyticsPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const [days, setDays] = useState(7);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['analytics-full', selectedAccountId, days],
    queryFn: () =>
      apiFetch<AnalyticsPayload>(
        `/api/analytics?igAccountId=${encodeURIComponent(selectedAccountId)}&days=${days}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: rulesData } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: RuleSummary[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const ruleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rulesData?.rules ?? []) {
      map.set(r.id, r.name);
    }
    return map;
  }, [rulesData]);

  const dailyChartSeries = useMemo(() => {
    const byDate = new Map<string, { date: string; dms: number; clicks: number }>();
    for (const row of data?.daily ?? []) {
      const curr = byDate.get(row.date) ?? { date: row.date, dms: 0, clicks: 0 };
      curr.dms += row.dmsSent;
      curr.clicks += row.linkClicks;
      byDate.set(row.date, curr);
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);
  }, [data]);

  const maxDailyDms = Math.max(1, ...dailyChartSeries.map((d) => d.dms));

  const dayOptions = [
    { value: '7', label: 'Last 7 days' },
    ...(me.limits.analyticsMaxDays >= 30
      ? [{ value: '30', label: 'Last 30 days' }]
      : []),
    ...(me.limits.analyticsMaxDays >= 90
      ? [{ value: '90', label: 'Last 90 days' }]
      : []),
  ];

  const tableRows = useMemo(
    () =>
      (data?.daily ?? []).map((row, idx) => ({
        ...row,
        rowId: `${row.date}-${row.ruleId}-${idx}`,
      })),
    [data],
  );

  const stats = [
    { label: 'Matched triggers', value: data?.totals.commentsMatched ?? 0 },
    { label: 'DMs delivered', value: data?.totals.dmsSent ?? 0 },
    { label: 'Follow-Gate passes', value: data?.totals.followGatePassed ?? 0 },
    { label: 'Bio link clicks', value: data?.totals.linkClicks ?? 0 },
  ];

  if (!selectedAccountId) {
    return (
      <Card padding={8}>
        <EmptyState
          title="No Instagram account selected"
          description="Connect an Instagram Creator or Business account to inspect delivery analytics."
        />
      </Card>
    );
  }

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Analytics</Heading>
          <Text type="supporting" color="secondary">
            DMs, link clicks and Follow-Gate results by day
          </Text>
        </VStack>
        <Selector
          label="Date range"
          isLabelHidden
          value={String(days)}
          onChange={(val) => {
            if (val) setDays(Number(val));
          }}
          options={dayOptions}
        />
      </HStack>

      {isError && (
        <Banner
          status="error"
          title="Unable to load analytics"
          description="Check your API connection and try again."
          endContent={
            <Button
              variant="secondary"
              size="sm"
              label="Retry"
              onClick={() => void refetch()}
            />
          }
        />
      )}

      <Grid columns={{ minWidth: 180, max: 4 }} gap={4}>
        {stats.map((stat) => (
          <VStack key={stat.label} gap={1}>
            <Text type="supporting" color="secondary">
              {stat.label}
            </Text>
            <Text type="display-3" weight="semibold" hasTabularNumbers>
              {stat.value.toLocaleString()}
            </Text>
          </VStack>
        ))}
      </Grid>

      <Card padding={5}>
        <VStack gap={4}>
          <HStack justify="between" align="center" wrap="wrap" gap={2}>
            <Heading level={2}>Daily DM volume</Heading>
            <Text type="supporting" color="secondary">
              DMs sent per day across active rules
            </Text>
          </HStack>

          {isLoading ? (
            <Skeleton height={180} />
          ) : dailyChartSeries.length === 0 ? (
            <EmptyState
              isCompact
              title="No daily volume recorded"
              description="Triggered DMs and Link-in-Bio clicks will appear here as activity arrives."
            />
          ) : (
            <VStack gap={2}>
              <HStack
                align="end"
                gap={2}
                height={176}
                style={{
                  borderBottom: '1px solid var(--color-border)',
                  paddingBottom: 8,
                }}
              >
                {dailyChartSeries.map((item) => {
                  const pct = Math.max(6, Math.round((item.dms / maxDailyDms) * 100));
                  return (
                    <VStack
                      key={item.date}
                      height="100%"
                      justify="end"
                      align="center"
                      gap={1}
                      className="flex-1 min-w-0"
                    >
                      <VisuallyHidden>
                        {`${item.date}: ${item.dms} DMs sent, ${item.clicks} link clicks`}
                      </VisuallyHidden>
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {item.dms}
                      </Text>
                      <VStack
                        aria-hidden="true"
                        className="w-full max-w-10 rounded-t-md bg-brand-500"
                        style={{ height: `${pct}%` }}
                      />
                    </VStack>
                  );
                })}
              </HStack>
              <HStack gap={2}>
                {dailyChartSeries.map((item) => (
                  <VStack key={item.date} align="center" className="flex-1 min-w-0">
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {item.date.slice(5)}
                    </Text>
                  </VStack>
                ))}
              </HStack>
            </VStack>
          )}
        </VStack>
      </Card>

      <Card padding={5}>
        <VStack gap={4}>
          <Heading level={2}>Daily breakdown by source</Heading>
          {isLoading ? (
            <Skeleton height={180} />
          ) : (
            <Table
              data={tableRows}
              idKey="rowId"
              density="balanced"
              hasHover
              emptyState={
                <EmptyState
                  isCompact
                  title="No rollup rows in this range"
                  description="Events are recorded daily as rules trigger and links are clicked."
                />
              }
              columns={[
                {
                  key: 'date',
                  header: 'Date',
                  renderCell: (row) => (
                    <Text hasTabularNumbers>{row.date}</Text>
                  ),
                },
                {
                  key: 'ruleId',
                  header: 'Rule or source',
                  renderCell: (row) => (
                    <Text color="secondary">
                      {row.ruleId === '__bio__'
                        ? 'Link-in-Bio'
                        : ruleNameMap.get(row.ruleId) ?? row.ruleId.slice(0, 8)}
                    </Text>
                  ),
                },
                {
                  key: 'dmsSent',
                  header: 'DMs sent',
                  align: 'end',
                  renderCell: (row) => (
                    <Text hasTabularNumbers>{row.dmsSent.toLocaleString()}</Text>
                  ),
                },
                {
                  key: 'followGatePassed',
                  header: 'Follow passes',
                  align: 'end',
                  renderCell: (row) => (
                    <Text hasTabularNumbers>
                      {row.followGatePassed.toLocaleString()}
                    </Text>
                  ),
                },
                {
                  key: 'linkClicks',
                  header: 'Bio clicks',
                  align: 'end',
                  renderCell: (row) => (
                    <Text hasTabularNumbers>{row.linkClicks.toLocaleString()}</Text>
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
