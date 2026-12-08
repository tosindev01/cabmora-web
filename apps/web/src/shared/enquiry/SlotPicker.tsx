import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react';

import { Modal } from '@cabmora/ui';

import { fetchOpenSlots } from './api';

interface Props {
  /** The chosen instant, ISO, or null for "no preference". */
  value: string | null;
  onChange: (slot: string | null) => void;
  tone?: 'light' | 'dark';
}

const TZ = 'Europe/London';

/** Matches MAX_HORIZON_DAYS on the API. Beyond it nothing is offered. */
const HORIZON_DAYS = 60;

/** Monday first — this is a UK studio, and a Sunday-first grid misreads. */
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const dayKey = (value: Date | string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(typeof value === 'string' ? new Date(value) : value);

const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(iso))
    .replace(/\s?([ap])m/i, (_, p: string) => p.toLowerCase() + 'm');

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: TZ,
  });

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

/**
 * Pick a time to talk, in a month calendar.
 */
export function SlotPicker({ value, onChange, tone = 'light' }: Props) {
  const isDark = tone === 'dark';
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  /** Free slots by month key, so paging back does not refetch. */
  const [byMonth, setByMonth] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(value ? dayKey(value) : null);

  const key = monthKey(month);
  const known = byMonth[key];

  useEffect(() => {
    if (!open || known !== undefined) return;
    let cancelled = false;
    setLoading(true);
    const from = new Date(month);
    const to = new Date(addMonths(month, 1).getTime() - 1);
    fetchOpenSlots(from.toISOString(), to.toISOString())
      .then((result) => {
        if (!cancelled) setByMonth((prev) => ({ ...prev, [key]: result.slots }));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, month, key, known]);

  /** Which days in the shown month have anything free, and what. */
  const slotsByDay = useMemo(() => {
    const grouped: Record<string, string[]> = {};
    for (const slot of known ?? []) {
      const dk = dayKey(slot);
      (grouped[dk] ??= []).push(slot);
    }
    return grouped;
  }, [known]);

  /** Leading blanks then every day, Monday first. */
  const cells = useMemo(() => {
    const first = startOfMonth(month);
    const blanks = (first.getDay() + 6) % 7;
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: blanks }, () => null),
      ...Array.from({ length }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
    ];
  }, [month]);

  const horizon = useMemo(() => {
    const end = new Date();
    end.setDate(end.getDate() + HORIZON_DAYS);
    return startOfMonth(end);
  }, []);
  const canGoBack = month > startOfMonth(new Date());
  const canGoForward = month < horizon;

  const choose = useCallback(
    (slot: string) => {
      onChange(slot);
      setOpen(false);
    },
    [onChange],
  );

  const chosenTimes = day ? (slotsByDay[day] ?? []) : [];

  return (
    <div>
      <span
        className={`block text-[11px] tracking-[0.15em] uppercase font-medium mb-3 ${
          isDark ? 'text-canvas/70' : 'text-ink/60'
        }`}
      >
        Preferred Time{' '}
        <span className={`normal-case tracking-normal ${isDark ? 'text-canvas/45' : 'text-ink/35'}`}>
          (optional)
        </span>
      </span>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full px-4 py-3 text-left text-[14px] outline-none transition-colors duration-300 cursor-pointer flex items-center gap-3 border ${
          isDark
            ? 'bg-panel-900 border-canvas/15 hover:border-canvas/35 focus:border-gold'
            : 'bg-canvas border-ink/10 hover:border-ink/35 focus:border-gold'
        }`}
      >
        <CalendarDays size={16} className="text-gold flex-shrink-0" aria-hidden />
        {value ? (
          <span className={isDark ? 'text-canvas' : 'text-ink'}>
            {longDate(value)} at {timeLabel(value)}
          </span>
        ) : (
          <span className={isDark ? 'text-canvas/45' : 'text-ink/40'}>Choose a date and time</span>
        )}
      </button>

      <div className="flex items-center justify-between gap-4 mt-2">
        <p className={`text-[12px] ${isDark ? 'text-canvas/50' : 'text-ink/40'}`}>
          {value
            ? 'Nothing is booked until we confirm it by email.'
            : 'Or leave it and we will suggest a time when we reply.'}
        </p>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={`text-[12px] hover:text-gold transition-colors cursor-pointer flex-shrink-0 underline underline-offset-2 ${
              isDark ? 'text-canvas/60' : 'text-ink/45'
            }`}
          >
            Clear
          </button>
        )}
      </div>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Choose a time"
        description="Pick when suits you. We will confirm by email, and offer another time if we cannot make it."
        size="md"
        tone={tone}
      >
        <div className="space-y-5">
          {/* Month */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMonth(addMonths(month, -1))}
              disabled={!canGoBack}
              aria-label="Previous month"
              className={`p-2 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                isDark
                  ? 'border-canvas/15 text-canvas/70 hover:bg-canvas/5'
                  : 'border-ink/10 text-ink/60 hover:bg-canvas'
              }`}
            >
              <ChevronLeft size={16} />
            </button>
            <span className={`font-serif text-[19px] ${isDark ? 'text-canvas' : 'text-ink'}`}>
              {month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() => setMonth(addMonths(month, 1))}
              disabled={!canGoForward}
              aria-label="Next month"
              className={`p-2 rounded-lg border disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer ${
                isDark
                  ? 'border-canvas/15 text-canvas/70 hover:bg-canvas/5'
                  : 'border-ink/10 text-ink/60 hover:bg-canvas'
              }`}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Grid */}
          <div>
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((w) => (
                <span
                  key={w}
                  className={`text-[9.5px] tracking-[0.12em] uppercase text-center py-1 ${
                    isDark ? 'text-canvas/45' : 'text-ink/35'
                  }`}
                >
                  {w}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((date, i) => {
                if (!date) return <span key={`blank-${i}`} />;
                const dk = dayKey(date);
                const free = (slotsByDay[dk] ?? []).length;
                const on = dk === day;
                return (
                  <button
                    key={dk}
                    type="button"
                    disabled={free === 0}
                    onClick={() => setDay(dk)}
                    aria-label={`${date.toLocaleDateString('en-GB', { dateStyle: 'full' })}${
                      free ? `, ${free} times free` : ', nothing free'
                    }`}
                    aria-pressed={on}
                    className={`aspect-square text-[13.5px] transition-colors duration-150 rounded-lg ${
                      on
                        ? isDark
                          ? 'bg-gold text-ink font-medium'
                          : 'bg-ink text-canvas font-medium'
                        : free
                          ? isDark
                            ? 'text-canvas hover:bg-canvas/10 border border-canvas/15 cursor-pointer'
                            : 'text-ink hover:bg-canvas border border-ink/10 cursor-pointer'
                          : isDark
                            ? 'text-canvas/20 cursor-not-allowed'
                            : 'text-ink/20 cursor-not-allowed'
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            {loading && (
              <p className={`text-[12.5px] mt-3 ${isDark ? 'text-canvas/50' : 'text-ink/40'}`}>
                Checking the diary…
              </p>
            )}
            {failed && (
              <p className={`text-[12.5px] mt-3 ${isDark ? 'text-canvas/65' : 'text-ink/55'}`}>
                We could not load our diary just now. Send the enquiry and we will offer you some
                times.
              </p>
            )}
            {!loading && !failed && known !== undefined && Object.keys(slotsByDay).length === 0 && (
              <p className={`text-[12.5px] mt-3 ${isDark ? 'text-canvas/55' : 'text-ink/45'}`}>
                Nothing free this month.
              </p>
            )}
          </div>

          {/* Times on the chosen day */}
          {day && chosenTimes.length > 0 && (
            <div className={`border-t pt-5 ${isDark ? 'border-canvas/15' : 'border-ink/10'}`}>
              <p
                className={`text-[11px] tracking-[0.15em] uppercase font-medium mb-3 ${
                  isDark ? 'text-canvas/60' : 'text-ink/50'
                }`}
              >
                {new Date(chosenTimes[0]!).toLocaleDateString('en-GB', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  timeZone: TZ,
                })}
              </p>
              <div className="flex flex-wrap gap-2">
                {chosenTimes.map((slot) => {
                  const on = slot === value;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => choose(slot)}
                      aria-pressed={on}
                      className={`px-4 py-2.5 text-[13px] border rounded-lg transition-colors duration-200 cursor-pointer inline-flex items-center gap-1.5 ${
                        on
                          ? 'bg-gold text-ink border-gold font-medium'
                          : isDark
                            ? 'bg-panel-800 border-canvas/15 text-canvas/85 hover:border-gold'
                            : 'bg-canvas border-ink/10 text-ink/75 hover:border-ink/35'
                      }`}
                    >
                      {on && <Check size={13} />}
                      {timeLabel(slot)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
