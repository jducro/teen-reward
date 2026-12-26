import { useIntl } from 'react-intl';
import type { TeenBanPeriod } from '../type';

/** Tells a banned teen why nothing works, on every screen. */
export default function BanBanner({ ban }: { ban: TeenBanPeriod }) {
  const intl = useIntl();
  const date = new Intl.DateTimeFormat(intl.locale, { dateStyle: 'long', timeStyle: 'short', timeZone: ban.timeZone }).format(new Date(ban.endsAtIso));

  return (
    <section className="mx-5 mt-3 grid gap-1 rounded-2xl bg-danger-soft px-4 py-3 text-danger">
      <p className="font-extrabold">🚫 {intl.formatMessage({ id: 'ban.teen.until', defaultMessage: 'You are banned until {date}' }, { date })}</p>
      <p className="text-sm">{intl.formatMessage({ id: 'ban.teen.help', defaultMessage: 'Until then, you cannot submit missions or redeem rewards.' })}</p>
    </section>
  );
}
