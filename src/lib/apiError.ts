/** Turns an axios error into a sentence a person can act on. */
export function describeApiError(err: any, fallback: string): string {
  if (err?.response?.status === 503) {
    return "The database isn't connected. Check MONGODB_URI and restart the server.";
  }
  if (!err?.response) {
    return "Can't reach the server. Check your connection and try again.";
  }
  return err.response.data?.error || fallback;
}
