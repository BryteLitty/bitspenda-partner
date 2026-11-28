import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlatformMessage } from '@/types/messaging';
import { messageMeta, TONE_SURFACE } from '@/features/notifications/messageMeta';
import { cn } from '@/lib/utils';

interface PlatformBannerProps {
  message: PlatformMessage;
  onDismiss?: (id: string) => void;
}

export function PlatformBanner({ message, onDismiss }: PlatformBannerProps) {
  const meta = messageMeta(message.type);
  const tone = TONE_SURFACE[meta.tone];
  const Icon = meta.icon;

  return (
    <div role={meta.tone === 'negative' ? 'alert' : 'status'} className={cn('border-b px-4 py-3 lg:px-8', tone.surface)}>
      <div className="mx-auto flex max-w-7xl items-start gap-3">
        <Icon aria-hidden="true" className={cn('mt-0.5 h-5 w-5 shrink-0', tone.icon)} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{message.title}</p>
          <p className="mt-0.5 text-sm opacity-90">{message.content}</p>
        </div>
        {message.dismissible && onDismiss && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mr-1 -mt-1 shrink-0 text-current hover:bg-black/10 dark:hover:bg-white/10"
            onClick={() => onDismiss(message.id)}
            aria-label={`Dismiss: ${message.title}`}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
