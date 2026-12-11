// Notifiche non bloccanti: gli editor emettono, <Toaster/> mostra.
export const NOTIFY_EVENT = 'cronacheapp:notify';

export function notify(message, type = 'info') {
  window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail: { message, type } }));
}
