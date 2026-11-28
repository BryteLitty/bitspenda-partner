import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

/** Copies text and reports "copied" only after the clipboard write succeeds. */
export function useCopy(resetMs = 2000) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), resetMs);
        return true;
      } catch {
        toast.error("Couldn't copy to the clipboard. Select the text and copy it manually.");
        return false;
      }
    },
    [resetMs],
  );

  return { copied, copy };
}
