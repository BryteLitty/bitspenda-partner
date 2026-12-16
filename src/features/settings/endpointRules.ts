/** Why an endpoint URL can't be used, or null if it can. The API also refuses private addresses when it sends. */
export function endpointUrlProblem(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Enter the endpoint URL';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter a full URL, like https://api.example.com/webhooks';
  }
  if (url.protocol !== 'https:') return 'The URL must start with https://';
  if (url.username || url.password) return "The URL can't contain a username or password";
  if (value.length > 2048) return 'The URL is too long';
  return null;
}

/** A short label for the events an endpoint gets. */
export function eventsLabel(events: string[]): string {
  if (events.length === 0) return 'All events';
  if (events.length === 1) return events[0];
  return `${events.length} events`;
}
