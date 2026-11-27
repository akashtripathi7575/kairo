import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useApp } from '../store';
import { useDebouncedSaver, useToday } from '../hooks';
import { api } from '../api';
import { addDays, parseISODate } from '@shared/dates';
import { formatDateLong, formatDateShort, formatMonthYear, relativeDay } from '../lib/format';
import { Highlight } from '../components/Highlight';
import type { JournalSummary } from '@shared/types';

const PROMPTS = [
  'How are you feeling today?',
  'What went well today?',
  'What did you learn?',
  'What would make tomorrow great?',
  'What are you grateful for?',
  'What is on your mind?',
];

function JournalEditor({ date, today }: { date: string; today: string }) {
  const { saveJournal, set } = useApp.getState();
  const [body, setBody] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<'saved' | 'editing' | 'saving'>('saved');
  const ref = useRef<HTMLTextAreaElement>(null);
  const saver = useDebouncedSaver<string>(async (v) => {
    setStatus('saving');
    await saveJournal(date, v);
    setStatus((s) => (s === 'saving' ? 'saved' : s));
  });

  useEffect(() => {
    let alive = true;
    void api.getJournal(date).then((e) => {
      if (!alive) return;
      setBody(e?.body ?? '');
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [date]);

  // Once the entry is loaded (and the textarea enabled), put the cursor at the end, ready to type.
  useEffect(() => {
    const el = ref.current;
    if (!loaded || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [loaded]);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const prompt = PROMPTS[parseISODate(date).getDate() % PROMPTS.length];

  return (
    <div className="split-editor" data-testid="journal-editor">
      <div className="editor-bar">
        <button className="icon-btn sm" aria-label="Previous day" title="Previous day" onClick={() => set({ journalDate: addDays(date, -1) })}>
          <ChevronLeft size={16} />
        </button>
        <button
          className="icon-btn sm"
          aria-label="Next day"
          title="Next day"
          onClick={() => set({ journalDate: addDays(date, 1) })}
          disabled={date >= today}
        >
          <ChevronRight size={16} />
        </button>
        <span className="save-state" aria-live="polite" style={{ marginLeft: 6 }}>
          {status === 'saved' ? (
            <>
              <Check size={13} /> Saved
            </>
          ) : (
            'Saving…'
          )}
        </span>
        <span className="small muted">· {words} words</span>
        <span className="spacer" />
        {date !== today && (
          <button className="btn sm ghost" onClick={() => set({ journalDate: today })}>
            Today
          </button>
        )}
      </div>
      <div className="editor-scroll">
        <div className="editor-heading">
          <div className="small muted">{relativeDay(date, today)}</div>
          <h2 data-testid="journal-date">{formatDateLong(date, true)}</h2>
        </div>
        <textarea
          ref={ref}
          className="editor-body"
          value={body}
          disabled={!loaded}
          placeholder={loaded ? prompt : 'Loading…'}
          onChange={(e) => {
            setBody(e.target.value);
            setStatus('editing');
            saver.queue(e.target.value);
          }}
          aria-label={`Journal entry for ${formatDateLong(date, true)}`}
          data-testid="journal-body"
        />
      </div>
    </div>
  );
}

export function JournalView() {
  const date = useApp((s) => s.journalDate);
  const journal = useApp((s) => s.journal);
  const set = useApp((s) => s.set);
  const today = useToday();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<JournalSummary[] | null>(null);

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setResults(null);
      return;
    }
    const t = window.setTimeout(() => void api.listJournal(query).then(setResults), 150);
    return () => window.clearTimeout(t);
  }, [q, journal]);

  const list = results ?? journal;
  const grouped = useMemo(() => {
    const items = [...list];
    if (!results && !items.some((j) => j.date === today)) {
      items.unshift({ date: today, snippet: '', words: 0, updatedAt: '' });
    }
    const groups: Array<{ label: string; items: JournalSummary[] }> = [];
    for (const it of items) {
      const label = formatMonthYear(parseISODate(it.date));
      const g = groups[groups.length - 1];
      if (g && g.label === label) g.items.push(it);
      else groups.push({ label, items: [it] });
    }
    return groups;
  }, [list, results, today]);

  return (
    <div className="page full" data-testid="journal">
      <div className="page-head">
        <div>
          <h1 className="page-title">Journal</h1>
          <p className="page-sub">
            {journal.length ? `${journal.length} ${journal.length === 1 ? 'entry' : 'entries'}` : 'One page a day. It saves as you type.'}
          </p>
        </div>
        <span className="spacer" />
        <input
          type="date"
          className="input date"
          value={date}
          max={today}
          onChange={(e) => e.target.value && set({ journalDate: e.target.value })}
          aria-label="Go to date"
        />
        {date !== today && (
          <button className="btn" onClick={() => set({ journalDate: today })}>
            Today
          </button>
        )}
      </div>
      <div className="split">
        <div className="split-list">
          <div className="split-tools">
            <div className="search">
              <Search size={15} />
              <input
                className="input"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search entries"
                aria-label="Search journal"
                data-testid="journal-search"
              />
            </div>
          </div>
          <div className="list-scroll" aria-label="Journal entries">
            {grouped.map((g) => (
              <div key={g.label}>
                <div className="list-group">{g.label}</div>
                {g.items.map((j) => (
                  <button
                    key={j.date}
                    className={`list-item${j.date === date ? ' active' : ''}`}
                    onClick={() => set({ journalDate: j.date })}
                    aria-current={j.date === date ? 'true' : undefined}
                    data-journal-date={j.date}
                  >
                    <div className="li-title">
                      <span>{j.date === today ? 'Today' : formatDateShort(j.date)}</span>
                      {j.words > 0 && <span className="li-date" style={{ marginLeft: 'auto' }}>{j.words} words</span>}
                    </div>
                    <div className="li-snippet">
                      {j.snippet ? <Highlight text={j.snippet} query={q} /> : <span>Not written yet</span>}
                    </div>
                  </button>
                ))}
              </div>
            ))}
            {results && !results.length && (
              <div className="empty" style={{ padding: '24px 8px' }}>
                <span className="empty-text">No entries match “{q}”.</span>
              </div>
            )}
          </div>
        </div>
        <JournalEditor key={date} date={date} today={today} />
      </div>
    </div>
  );
}
