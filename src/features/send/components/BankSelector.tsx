import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Building2, ChevronDown, Search, Check } from 'lucide-react';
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
      <div className="flex items-center justify-center h-10 border rounded-lg bg-muted">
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
        className={cn(
          'flex items-center justify-between w-full h-11 px-3 text-sm border-2 rounded-lg bg-background transition-all',
          open ? 'border-primary ring-2 ring-primary/20' : 'border-input hover:border-muted-foreground/50',
          selectedBank ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-muted-foreground" />
          <span className={selectedBank ? 'font-medium' : ''}>
            {selectedBank?.name || 'Select a bank...'}
          </span>
        </div>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 w-full mt-1 bg-background border rounded-lg shadow-xl overflow-hidden">
            {/* Search Box */}
            <div className="p-2 border-b bg-muted/30">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                  placeholder="Search banks..."
                  className="pl-9 h-9"
                  autoFocus
                />
              </div>
              {/* Bank count hint */}
              <p className="text-xs text-muted-foreground mt-1.5 px-1">
                {search
                  ? `${filteredBanks.length} bank${filteredBanks.length !== 1 ? 's' : ''} found`
                  : `${banks.length} banks available • Scroll to see all`
                }
              </p>
            </div>

            {/* Bank List - Scrollable */}
            <div
              className="overflow-y-auto max-h-72 overscroll-contain"
              style={{ scrollbarWidth: 'thin' }}
            >
              {filteredBanks.length === 0 ? (
                <div className="px-3 py-6 text-sm text-muted-foreground text-center">
                  <Building2 className="h-8 w-8 mx-auto mb-2 opacity-30" />
                  No banks found for "{search}"
                </div>
              ) : (
                <div className="py-1">
                  {filteredBanks.map((bank) => (
                    <button
                      key={bank.code}
                      type="button"
                      onClick={() => {
                        onSelect(bank.code);
                        setOpen(false);
                        setSearch('');
                      }}
                      className={cn(
                        'w-full px-3 py-2.5 text-left text-sm flex items-center justify-between hover:bg-muted transition-colors',
                        bank.code === selectedCode && 'bg-brand-subtle text-brand-text font-medium'
                      )}
                    >
                      <span>{bank.name}</span>
                      {bank.code === selectedCode && (
                        <Check className="h-4 w-4 text-brand-text" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
