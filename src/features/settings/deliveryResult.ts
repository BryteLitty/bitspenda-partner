import { toast } from 'sonner';
import type { WebhookDelivery } from '@/api/webhooks';

/** "200", or "No response" when the request never got an answer. */
export function responseText(d: WebhookDelivery): string {
  return d.response_status ? String(d.response_status) : d.attempts > 0 ? 'No response' : '—';
}

/** Tells the user how a send went, as a toast. */
export function announceDelivery(d: WebhookDelivery, what: string) {
  if (d.state === 'delivered') {
    toast.success(`${what} delivered`, { description: `Your server answered ${d.response_status}.` });
  } else if (d.state === 'retrying') {
    toast.warning(`${what} failed; it will be retried`, { description: `Your server answered ${responseText(d)}.` });
  } else {
    toast.error(`${what} failed`, { description: d.response_status ? `Your server answered ${d.response_status}.` : 'Your server could not be reached.' });
  }
}
