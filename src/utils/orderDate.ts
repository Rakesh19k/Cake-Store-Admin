import type { Order } from '../types';

export function formatOrderDateParts(order: Pick<Order, 'orderDate' | 'orderTime' | 'dateDisplay' | 'createdAt'>): {
  date: string;
  time: string;
  combined: string;
} {
  const explicitDate = order.orderDate?.trim() || '';
  const explicitTime = order.orderTime?.trim() || '';

  if (explicitDate || explicitTime) {
    const combined =
      explicitDate && explicitTime
        ? `${explicitDate}, ${explicitTime}`
        : explicitDate || explicitTime;
    return {
      date: explicitDate,
      time: explicitTime,
      combined,
    };
  }

  const rawDisplay = order.dateDisplay?.trim() || '';
  if (rawDisplay && rawDisplay.toLowerCase() !== 'just now') {
    const commaIdx = rawDisplay.lastIndexOf(',');
    if (commaIdx > 0) {
      const date = rawDisplay.slice(0, commaIdx).trim();
      const time = rawDisplay.slice(commaIdx + 1).trim();
      return { date, time, combined: `${date}, ${time}` };
    }
    return { date: rawDisplay, time: '', combined: rawDisplay };
  }

  if (order.createdAt) {
    const parsed = new Date(order.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      const date = parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
      const time = parsed.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      return { date, time, combined: `${date}, ${time}` };
    }
  }

  return {
    date: rawDisplay || 'Today',
    time: '',
    combined: rawDisplay || 'Today',
  };
}
