import { create } from 'zustand';
import type { Payout } from '@/types/payout';
import type { Country } from '@/features/send/constants';
import { SUPPORTED_COUNTRIES } from '@/features/send/constants';

export type SendStep = 0 | 1 | 2 | 3; // country, amount, confirm, receipt

interface FormData {
  amount: string;
  accountNumber: string;
  accountName: string;
  bankCode: string;
  network: string;
}

interface PayoutState {
  // Step tracking
  currentStep: SendStep;

  // Country selection
  selectedCountry: Country;

  // Form data
  formData: FormData;

  // Quote data
  quote: Payout | null;

  // Final result
  result: Payout | null;

  // Actions
  setStep: (step: SendStep) => void;
  nextStep: () => void;
  prevStep: () => void;
  setCountry: (country: Country) => void;
  setFormData: (data: Partial<FormData>) => void;
  setQuote: (quote: Payout) => void;
  setResult: (result: Payout) => void;
  reset: () => void;
}

const initialFormData: FormData = {
  amount: '',
  accountNumber: '',
  accountName: '',
  bankCode: '',
  network: '',
};

export const usePayoutStore = create<PayoutState>((set) => ({
  currentStep: 0,
  selectedCountry: SUPPORTED_COUNTRIES[0],
  formData: { ...initialFormData },
  quote: null,
  result: null,

  setStep: (step) => set({ currentStep: step }),

  nextStep: () =>
    set((state) => ({
      currentStep: Math.min(state.currentStep + 1, 3) as SendStep,
    })),

  prevStep: () =>
    set((state) => ({
      currentStep: Math.max(state.currentStep - 1, 0) as SendStep,
    })),

  setCountry: (country) =>
    set({
      selectedCountry: country,
      formData: {
        ...initialFormData,
        network: country.network || '',
      },
    }),

  setFormData: (data) =>
    set((state) => ({
      formData: { ...state.formData, ...data },
    })),

  setQuote: (quote) => set({ quote }),

  setResult: (result) => set({ result }),

  reset: () =>
    set({
      currentStep: 0,
      selectedCountry: SUPPORTED_COUNTRIES[0],
      formData: { ...initialFormData },
      quote: null,
      result: null,
    }),
}));
