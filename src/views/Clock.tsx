import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Globe, GripVertical, Plus, Search, X } from 'lucide-react';
import { useApp } from '../store';
import { useNow } from '../hooks';
import { formatDateLong, formatTime } from '../lib/format';
import { localZone, searchCities, zonedParts, zoneOffsetMinutes, type CityOption } from '../lib/cities';
import { todayISO } from '@shared/dates';
import type { City } from '@shared/types';

const pad = (n: number) => String(n).padStart(2, '0');

function offsetLabel(mins: number) {
  if (mins === 0) return 'Same time as you';
  const a = Math.abs(mins);
  const h = Math.floor(a / 60);
  const m = a % 60;
  const span = `${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`;
  return `${span} ${mins > 0 ? 'ahead' : 'behind'}`;
}

function utcLabel(mins: number) {
  const sign = mins >= 0 ? '+' : '−';
  const a = Math.abs(mins);
  return `UTC${sign}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''}`;
}

/** Friendly local zone name, e.g. "India Standard Time" (avoids legacy IDs like Asia/Calcutta). */
function zoneName(now: Date): string | undefined {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZoneName: 'long' })
      .formatToParts(now)
      .find((p) => p.type === 'timeZoneName')?.value;
  } catch {
    return undefined;
  }
}

function CityCombo({ onPick }: { onPick: (c: CityOption) => void }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchCities(q, 8), [q]);
  const pick = (c: CityOption) => {
    onPick(c);
    setQ('');
    setOpen(false);
  };
  return (
    <div className="combo">
      <div className="search">
        <Search size={15} />
        <input
          className="input"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="city-listbox"
          aria-activedescendant={open && results[active] ? `city-opt-${active}` : undefined}
          aria-autocomplete="list"
          value={q}
          placeholder="Add a city or time zone"
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault();
              pick(results[active]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          data-testid="city-search"
        />
      </div>
      {open && results.length > 0 && (
        <div className="combo-list" role="listbox" id="city-listbox" aria-label="Matching cities">
          {results.map((c, i) => (
            <button
              key={`${c.tz}-${c.label}`}
              id={`city-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="combo-opt"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(c)}
              onMouseEnter={() => setActive(i)}
            >
              <Globe size={15} className="muted" aria-hidden />
              <span className="truncate" style={{ flex: 1 }}>
                <b style={{ fontWeight: 600 }}>{c.label}</b> <span className="muted small">{c.region}</span>
              </span>
              <span className="muted small">{c.tz}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClockView() {
  const now = useNow('second');
  const h24 = useApp((s) => s.settings.clock24h);
  const cities = useApp((s) => s.cities);
  const { setCities, updateSettings } = useApp.getState();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const zone = localZone();
  const localOffset = -now.getTimezoneOffset();
  const today = todayISO(now);
  const h = now.getHours();

  const save = (list: Array<Pick<City, 'tz' | 'label'> & { id?: string }>) => void setCities(list);
  const add = (c: CityOption) => {
    if (cities.some((x) => x.tz === c.tz && x.label === c.label)) return;
    save([...cities, { tz: c.tz, label: c.label }]);
  };
  const move = (id: string, delta: number) => {
    const i = cities.findIndex((c) => c.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= cities.length) return;
    const next = [...cities];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>(`[data-city-id="${id}"] [data-move="${delta > 0 ? 'down' : 'up'}"]`)?.focus(),
    );
  };
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const next = cities.filter((c) => c.id !== dragId);
    const idx = next.findIndex((c) => c.id === targetId);
    next.splice(idx, 0, cities.find((c) => c.id === dragId)!);
    save(next);
  };

  return (
    <div className="page" data-testid="clock">
      <div className="page-head">
        <div>
          <h1 className="page-title">World clock</h1>
          <p className="page-sub">Your time and the places you care about.</p>
        </div>
        <span className="spacer" />
        <div className="seg" role="group" aria-label="Clock format">
          <button aria-pressed={!h24} onClick={() => void updateSettings({ clock24h: false })}>
            12-hour
          </button>
          <button aria-pressed={h24} onClick={() => void updateSettings({ clock24h: true })}>
            24-hour
          </button>
        </div>
      </div>

      <section className="card local-clock" aria-label="Local time">
        <div className="local-time" data-testid="local-time">
          {h24 ? `${pad(h)}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` : `${h % 12 || 12}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`}
          {!h24 && <small>{h >= 12 ? 'PM' : 'AM'}</small>}
        </div>
        <div>
          <div style={{ fontWeight: 600 }}>{formatDateLong(today, true)}</div>
          <div className="muted small">
            {zoneName(now) ?? zone.replace(/_/g, ' ')} · {utcLabel(localOffset)}
          </div>
        </div>
      </section>

      <div style={{ marginTop: 24 }} className="row wrap">
        <CityCombo onPick={add} />
      </div>

      {cities.length > 0 ? (
        <div className="card wc-list" ref={listRef} role="list" aria-label="World clocks" style={{ padding: 4 }}>
          {cities.map((c, i) => {
            const p = zonedParts(now, c.tz);
            const cityDate = `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
            const dayRel = cityDate < today ? 'prev' : cityDate > today ? 'next' : 'same';
            const off = zoneOffsetMinutes(now, c.tz);
            const t = formatTime(new Date(2000, 0, 1, p.h, p.mi), h24);
            return (
              <div
                key={c.id}
                role="listitem"
                className={`wc-row${overId === c.id ? ' drag-over' : ''}`}
                data-city-id={c.id}
                draggable
                onDragStart={(e) => {
                  setDragId(c.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/kairo-city', c.id);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                onDragOver={(e) => {
                  if (dragId) {
                    e.preventDefault();
                    setOverId(c.id);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  dropOn(c.id);
                  setOverId(null);
                }}
              >
                <span className="wc-handle" aria-hidden title="Drag to reorder">
                  <GripVertical size={16} />
                </span>
                <div className="wc-city">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="wc-name truncate">{c.label}</span>
                    {dayRel !== 'same' && (
                      <span className={`wc-day ${dayRel}`} data-testid="wc-day">
                        {dayRel === 'prev' ? 'Yesterday' : 'Tomorrow'}
                      </span>
                    )}
                  </div>
                  <div className="wc-meta truncate">
                    {offsetLabel(off - localOffset)} · {utcLabel(off)}
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    className="icon-btn sm"
                    data-move="up"
                    aria-label={`Move ${c.label} up`}
                    disabled={i === 0}
                    onClick={() => move(c.id, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    className="icon-btn sm"
                    data-move="down"
                    aria-label={`Move ${c.label} down`}
                    disabled={i === cities.length - 1}
                    onClick={() => move(c.id, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    className="icon-btn sm danger"
                    aria-label={`Remove ${c.label}`}
                    onClick={() => save(cities.filter((x) => x.id !== c.id))}
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="wc-time" aria-label={`${c.label}: ${t}${dayRel === 'prev' ? ', yesterday' : dayRel === 'next' ? ', tomorrow' : ''}`}>
                  {t}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty">
          <Globe size={28} />
          <div className="empty-title">Add the places you care about</div>
          <div className="empty-text">Search for a city above, or start with one of these.</div>
          <div className="row wrap" style={{ justifyContent: 'center', marginTop: 6 }}>
            {[
              { label: 'London', tz: 'Europe/London', region: '' },
              { label: 'New York', tz: 'America/New_York', region: '' },
              { label: 'Tokyo', tz: 'Asia/Tokyo', region: '' },
              { label: 'Sydney', tz: 'Australia/Sydney', region: '' },
            ].map((c) => (
              <button key={c.tz} className="btn sm" onClick={() => add(c)}>
                <Plus size={14} /> {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
