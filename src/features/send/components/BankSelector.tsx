import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Bank } from '@/types/payout';

interface BankSelectorProps {
  banks: Bank[];
  loading: boolean;
  selectedCode: string;
  onSelect: (code: string) => void;
}

export function BankSelector({ banks, loading, selectedCode, onSelect }: BankSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedBank = banks.find((b) => b.code === selectedCode);
  const filteredBanks = search
    ? banks.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))
    : banks;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-10 border rounded-md bg-muted">
        <LoadingSpinner size="sm" />
        <span className="ml-2 text-sm text-muted-foreground">Loading banks...</span>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full h-10 px-3 text-sm border rounded-md bg-background hover:bg-muted/50"
      >
        <span className={selectedBank ? '' : 'text-muted-foreground'}>
          {selectedBank?.name || 'Select bank...'}
        </span>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 w-full mt-1 bg-background border rounded-md shadow-lg max-h-64 overflow-hidden">
            <div className="p-2 border-b">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                  placeholder="Search banks..."
                  className="pl-8"
                  autoFocus
                />
              </div>
            </div>
            <div className="overflow-y-auto max-h-48">
              {filteredBanks.length === 0 ? (
                <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                  No banks found
                </div>
              ) : (
                filteredBanks.map((bank) => (
                  <button
                    key={bank.code}
                    type="button"
                    onClick={() => {
                      onSelect(bank.code);
                      setOpen(false);
                      setSearch('');
                    }}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted transition-colors',
                      bank.code === selectedCode && 'bg-muted font-medium'
                    )}
                  >
                    {bank.name}
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
