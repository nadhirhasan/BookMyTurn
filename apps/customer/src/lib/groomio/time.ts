import { useEffect, useState } from 'react';
import type { Ticket } from './types';

const remaining = (deadline: number | null, serverNow: string | undefined, receivedAt: number) =>
  deadline == null ? 0 : Math.max(0, deadline - (Date.now() + (serverNow ? Date.parse(serverNow) - receivedAt : 0)));

/** Milliseconds left until the ticket's arrival deadline, measured on the server's clock. */
export function useCountdown(ticket: Ticket | null) {
  const deadline = ticket?.status === 'not_arrived' && ticket.deadline ? Date.parse(ticket.deadline) : null;
  const serverNow = ticket?.serverNow;
  const [left, setLeft] = useState(() => remaining(deadline, serverNow, Date.now()));
  useEffect(() => {
    const receivedAt = Date.now();
    const tick = () => setLeft(remaining(deadline, serverNow, receivedAt));
    const first = setTimeout(tick, 0);
    const timer = deadline == null ? null : setInterval(tick, 1000);
    return () => { clearTimeout(first); if (timer) clearInterval(timer); };
  }, [deadline, serverNow]);
  return deadline == null ? 0 : left;
}
export const countdownText = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
