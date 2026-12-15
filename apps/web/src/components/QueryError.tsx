import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';

export function QueryError({
  title,
  description = 'Check your API connection and try again.',
  onRetry,
}: {
  title: string;
  description?: string;
  onRetry: () => void;
}) {
  return (
    <Banner
      status="error"
      role="alert"
      title={title}
      description={description}
      endContent={
        <Button
          variant="secondary"
          size="sm"
          label="Retry"
          onClick={onRetry}
        />
      }
    />
  );
}
