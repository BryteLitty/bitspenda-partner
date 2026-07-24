import { SUPPORTED_COUNTRIES, type Country } from '../constants';
import { cn } from '@/lib/utils';

interface CountryStepProps {
  selectedCountry: Country;
  onSelect: (country: Country) => void;
}

export function CountryStep({ selectedCountry, onSelect }: CountryStepProps) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-xl font-semibold">Where are you sending to?</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Select the destination country
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {SUPPORTED_COUNTRIES.map((country) => (
          <button
            key={country.code}
            type="button"
            onClick={() => onSelect(country)}
            className={cn(
              'flex items-center gap-3 p-4 border rounded-xl text-left transition-all hover:shadow-md',
              selectedCountry.code === country.code
                ? 'border-[#F7931A] bg-[#F7931A]/5 ring-1 ring-[#F7931A]'
                : 'border-input hover:border-[#F7931A]/50'
            )}
          >
            <span className="text-3xl">{country.flag}</span>
            <div className="flex-1">
              <div className="font-medium">{country.name}</div>
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>{country.currency}</span>
                <span className="inline-block w-1 h-1 rounded-full bg-muted-foreground" />
                <span>{country.paymentType === 'bank' ? 'Bank Transfer' : 'Mobile Money'}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
