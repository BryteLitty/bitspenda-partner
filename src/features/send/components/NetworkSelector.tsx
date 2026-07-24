import { cn } from '@/lib/utils';
import { NETWORK_NAMES } from '../constants';

interface NetworkSelectorProps {
  networks: string[];
  selected: string;
  onSelect: (network: string) => void;
}

export function NetworkSelector({ networks, selected, onSelect }: NetworkSelectorProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {networks.map((network) => (
        <button
          key={network}
          type="button"
          onClick={() => onSelect(network)}
          className={cn(
            'flex items-center gap-2 p-3 border rounded-lg text-left transition-colors hover:border-[#F7931A]/50',
            selected === network ? 'border-[#F7931A] bg-[#F7931A]/5' : 'border-input'
          )}
        >
          <div
            className={cn(
              'w-4 h-4 rounded-full border-2 flex items-center justify-center',
              selected === network ? 'border-[#F7931A]' : 'border-muted-foreground'
            )}
          >
            {selected === network && <div className="w-2 h-2 rounded-full bg-[#F7931A]" />}
          </div>
          <span className="font-medium text-sm">{NETWORK_NAMES[network] || network.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}
