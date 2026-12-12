import { AlertTriangle, Info, X } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { IconButton } from '@astryxdesign/core/IconButton';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';

/**
 * Quiet inline notice for persistent guidance (not transient feedback).
 *
 * One hairline card, semantic colour only on the icon, text in the primary
 * and secondary roles. Replaces full-width status banners for instructions
 * that stay on screen until dismissed.
 */
export function Notice({
  tone,
  title,
  description,
  onDismiss,
}: {
  tone: 'warning' | 'info';
  title: string;
  description: string;
  onDismiss?: () => void;
}) {
  const Icon = tone === 'warning' ? AlertTriangle : Info;
  const iconColor =
    tone === 'warning' ? 'var(--color-text-warning)' : 'var(--color-text-info)';

  return (
    <Card padding={4}>
      <HStack gap={3} align="start">
        <Icon
          size={16}
          strokeWidth={1.5}
          className="mt-0.5 shrink-0"
          style={{ color: iconColor }}
          aria-hidden="true"
        />
        <VStack gap={0.5} className="min-w-0 flex-1">
          <Text type="label" weight="semibold">
            {title}
          </Text>
          <Text type="supporting" color="secondary">
            {description}
          </Text>
        </VStack>
        {onDismiss && (
          <IconButton
            variant="ghost"
            size="sm"
            label="Dismiss notice"
            icon={<X size={15} strokeWidth={1.5} />}
            onClick={onDismiss}
          />
        )}
      </HStack>
    </Card>
  );
}
