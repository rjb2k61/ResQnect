import { useEffect, useState } from 'react';

interface LiveClock {
  dateLabel: string;
  timeLabel: string;
}

function formatNow(): LiveClock {
  const now = new Date();
  const dateLabel = now.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return { dateLabel, timeLabel };
}

/** Returns formatted live date and 24-hour time updated every 15 seconds. */
export function useLiveClock(): LiveClock {
  const [clock, setClock] = useState<LiveClock>(() => formatNow());

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatNow());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  return clock;
}
