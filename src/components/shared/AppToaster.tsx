import { Toaster } from 'sonner';
import { useTheme } from '@/lib/theme';

/** App-wide toasts: follow the app theme, use the design tokens, one consistent style. */
export function AppToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="top-right"
      closeButton
      richColors
      duration={4500}
      toastOptions={{
        classNames: {
          toast: 'font-sans !rounded-xl !border !shadow-overlay',
          title: '!text-sm !font-semibold',
          description: '!text-sm !opacity-90',
        },
      }}
    />
  );
}
