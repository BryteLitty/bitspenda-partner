import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCopy } from '@/hooks/useCopy';

interface CopyButtonProps {
  value: string;
  /** What is being copied, for the accessible label ("Copy reference"). */
  label: string;
  showText?: boolean;
}

export function CopyButton({ value, label, showText }: CopyButtonProps) {
  const { copied, copy } = useCopy();
  return (
    <Button
      variant={showText ? 'outline' : 'ghost'}
      size={showText ? 'sm' : 'icon-sm'}
      onClick={() => copy(value)}
      aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
      title={copied ? 'Copied' : 'Copy'}
    >
      {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5 text-positive" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
      {showText && (copied ? 'Copied' : 'Copy')}
    </Button>
  );
}
