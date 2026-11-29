import apiClient from '../auth/apiClient';

// Keep the key after a network failure: the server may already have committed.
export async function submitCheckout(url, ventas, config = {}, cartIdentity = null) {
  const signature = JSON.stringify({ url, ventas, cartIdentity });
  const storageKey = 'vjh-pending-checkout';
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(storageKey)); } catch (_) { /* no pending checkout */ }
  if (!pending || pending.signature !== signature) {
    pending = { signature, id: crypto.randomUUID() };
    sessionStorage.setItem(storageKey, JSON.stringify(pending));
  }
  const response = await apiClient.post(url, { checkout_id: pending.id, ventas }, config);
  // Retain the key until the next, different checkout. A repeated submit of the
  // same cart cannot create a second purchase after a successful response.
  return response;
}
