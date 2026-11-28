import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '@/lib/utils';

/*
 * Drop-in shell for page-specific modals: renders the panel inside a Radix dialog,
 * so it gets role="dialog", aria-modal, a focus trap, Escape to close and focus
 * return. Put a <ModalTitle> inside for the accessible name.
 */
interface ModalShellProps {
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
  /** Prevent closing by Escape or clicking outside (e.g. while a request runs). */
  locked?: boolean;
}

export function ModalShell({ onClose, className, children, locked }: ModalShellProps) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && !locked && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => locked && e.preventDefault()}
          onPointerDownOutside={(e) => locked && e.preventDefault()}
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-overlay focus:outline-none',
            className,
          )}
        >
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const ModalTitle = DialogPrimitive.Title;
export const ModalClose = DialogPrimitive.Close;
