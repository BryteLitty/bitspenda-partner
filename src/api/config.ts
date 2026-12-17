// API origin. In development it defaults to a local backend; production builds never
// fall back to plain-HTTP localhost (an empty base means same-origin requests).
// Deploy builds fail early when VITE_API_URL is missing (see vite.config.ts).
import { IN_APP_TEST_MODE, SANDBOX_API_URL } from '@/lib/sandbox';

// In test mode every request goes to the sandbox engine instead.
export const API_URL: string = IN_APP_TEST_MODE
  ? SANDBOX_API_URL
  : import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8080' : '');
