import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import type { WifiSession } from '../type';
import Panel from './Panel';

const MINUTE = 60_000;

/** Wi-Fi access in progress, one line per teen. Nothing is shown when nobody has access. */
export default function WifiSessions({ sessions }: { sessions: WifiSession[] }) {
  const intl = useIntl();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE / 2);

    return () => window.clearInterval(timer);
  }, [sessions]);

  const sessionsInProgress = sessions.filter((session) => Date.parse(session.endsAt) > now);

  if (sessionsInProgress.length === 0) {
    return null;
  }

  const formatDate = (date: string) => intl.formatDate(date, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const formatRemaining = (milliseconds: number) => {
    const total = Math.ceil(milliseconds / MINUTE);
    const days = Math.floor(total / 1440);
    const hours = Math.floor((total % 1440) / 60);
    const minutes = total % 60;

    if (days > 0) {
      return intl.formatMessage({ id: 'wifiSessions.remaining.days', defaultMessage: '{days} d {hours} h left' }, { days, hours });
    }

    return hours > 0
      ? intl.formatMessage({ id: 'wifiSessions.remaining.hours', defaultMessage: '{hours} h {minutes} min left' }, { hours, minutes })
      : intl.formatMessage({ id: 'wifiSessions.remaining.minutes', defaultMessage: '{minutes} min left' }, { minutes });
  };

  return (
    <Panel title={intl.formatMessage({ id: 'wifiSessions.title', defaultMessage: 'Wi-Fi in progress' })}>
      {sessionsInProgress.map(({ teen, startedAt, endsAt }) => {
        const start = Date.parse(startedAt);
        const end = Date.parse(endsAt);
        const elapsed = Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));

        return (
          <article key={teen.id} className="grid gap-2 rounded-2xl border-2 border-solid border-cream-dark bg-cream p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="min-w-0 font-black wrap-anywhere">📶 {teen.name}</span>
              <strong>{formatRemaining(end - now)}</strong>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-cream-dark"
              role="progressbar"
              aria-label={intl.formatMessage({ id: 'wifiSessions.progress', defaultMessage: 'Wi-Fi time used by {name}' }, { name: teen.name })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={elapsed}
            >
              <div className="h-full rounded-full bg-brand" style={{ width: `${elapsed}%` }} />
            </div>
            <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted">
              <span>{intl.formatMessage({ id: 'wifiSessions.start', defaultMessage: 'Started: {date}' }, { date: formatDate(startedAt) })}</span>
              <span>{intl.formatMessage({ id: 'wifiSessions.end', defaultMessage: 'Ends: {date}' }, { date: formatDate(endsAt) })}</span>
            </div>
          </article>
        );
      })}
    </Panel>
  );
}
