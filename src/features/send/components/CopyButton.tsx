import { useState, useCallback } from 'react';
import { Copy, Check, AlertCircle } from 'lucide-react';

interface CopyButtonProps {
  value: string;
  className?: string;
}

export function CopyButton({ value, className = '' }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setError(false);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError(true);
      setTimeout(() => setError(false), 1500);
    }
  }, [value]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={error ? 'Failed to copy' : copied ? 'Copied!' : 'Copy to clipboard'}
      className={`p-2 bg-background border rounded-md hover:bg-muted transition-colors ${className}`}
    >
      {error ? (
        <AlertCircle className="h-4 w-4 text-negative" />
      ) : copied ? (
        <Check className="h-4 w-4 text-positive" />
      ) : (
        <Copy className="h-4 w-4 text-muted-foreground" />
      )}
    </button>
  );
}
