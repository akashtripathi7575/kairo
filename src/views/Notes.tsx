import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { useDebouncedSaver } from '../hooks';
import { api } from '../api';
import { Highlight, excerpt } from '../components/Highlight';
import type { Note } from '@shared/types';

const updatedFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function updatedLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return timeFmt.format(d);
  return updatedFmt.format(d);
}

function NoteEditor({ note }: { note: Note }) {
  const { saveNote, removeNote, set } = useApp.getState();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [status, setStatus] = useState<'saved' | 'editing' | 'saving'>('saved');
  const latest = useRef({ title, body });
  latest.current = { title, body };
  const saver = useDebouncedSaver<{ title: string; body: string }>(async (v) => {
    setStatus('saving');
    await saveNote(note.id, v);
    setStatus((s) => (s === 'saving' ? 'saved' : s));
  });

  // Quietly discard a note that was created and left completely empty.
  useEffect(
    () => () => {
      const { title: t, body: b } = latest.current;
      if (!t.trim() && !b.trim()) {
        void api.removeNote(note.id);
        useApp.setState((s) => ({ notes: s.notes.filter((n) => n.id !== note.id) }));
      }
    },
    [note.id],
  );

  const change = (patch: Partial<{ title: string; body: string }>) => {
    const next = { title, body, ...patch };
    if (patch.title !== undefined) setTitle(patch.title);
    if (patch.body !== undefined) setBody(patch.body);
    setStatus('editing');
    saver.queue(next);
  };

  const isNew = !note.title && !note.body;
  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <div className="split-editor" data-testid="note-editor">
      <div className="editor-bar">
        <span className="save-state" aria-live="polite">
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
        <button
          className={`icon-btn sm${note.pinned ? ' on' : ''}`}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
          title={note.pinned ? 'Unpin' : 'Pin to top'}
          aria-pressed={note.pinned}
          onClick={() => void saveNote(note.id, { pinned: !note.pinned })}
        >
          {note.pinned ? <PinOff size={16} /> : <Pin size={16} />}
        </button>
        <button
          className="icon-btn sm danger"
          aria-label="Delete note"
          title="Delete note"
          onClick={() => {
            saver.flush();
            set({ noteId: null });
            void removeNote(note.id);
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div className="editor-scroll">
        <input
          className="editor-title"
          value={title}
          placeholder="Untitled"
          autoFocus={isNew}
          onChange={(e) => change({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.currentTarget.nextElementSibling as HTMLTextAreaElement | null)?.focus();
            }
          }}
          aria-label="Note title"
          data-testid="note-title"
        />
        <textarea
          className="editor-body"
          value={body}
          placeholder="Start writing…"
          onChange={(e) => change({ body: e.target.value })}
          aria-label="Note text"
          data-testid="note-body"
        />
      </div>
    </div>
  );
}

export function NotesView() {
  const notes = useApp((s) => s.notes);
  const noteId = useApp((s) => s.noteId);
  const { set, addNote } = useApp.getState();
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = query ? notes.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(query)) : notes;
    return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.updatedAt < b.updatedAt ? 1 : -1));
  }, [notes, q]);

  const selected = notes.find((n) => n.id === noteId) ?? null;

  useEffect(() => {
    if (!noteId && notes.length) set({ noteId: filtered[0]?.id ?? notes[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, notes.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pinned = filtered.filter((n) => n.pinned);
  const others = filtered.filter((n) => !n.pinned);

  const item = (n: Note) => (
    <button
      key={n.id}
      className={`list-item${n.id === noteId ? ' active' : ''}`}
      onClick={() => set({ noteId: n.id })}
      aria-current={n.id === noteId ? 'true' : undefined}
      data-note-id={n.id}
    >
      <div className="li-title">
        <span>
          <Highlight text={n.title || 'Untitled'} query={q} />
        </span>
      </div>
      <div className="li-snippet">
        {n.body ? <Highlight text={excerpt(n.body, q)} query={q} /> : <span>No text</span>}
      </div>
      <div className="li-date">{updatedLabel(n.updatedAt)}</div>
    </button>
  );

  return (
    <div className="page full" data-testid="notes">
      <div className="page-head">
        <div>
          <h1 className="page-title">Notes</h1>
          <p className="page-sub">{notes.length ? `${notes.length} notes` : 'A quiet place for ideas, lists and plans.'}</p>
        </div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => void addNote()} data-testid="note-new">
          <Plus size={16} /> New note
        </button>
      </div>
      <div className="split">
        <div className="split-list">
          <div className="split-tools">
            <div className="search">
              <Search size={15} />
              <input
                ref={searchRef}
                className="input"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search notes (Ctrl+F)"
                aria-label="Search notes"
                data-testid="note-search"
              />
            </div>
          </div>
          <div className="list-scroll" role="group" aria-label="Notes">
            {pinned.length > 0 && <div className="list-group">Pinned</div>}
            {pinned.map(item)}
            {pinned.length > 0 && others.length > 0 && <div className="list-group">Notes</div>}
            {others.map(item)}
            {!filtered.length && (
              <div className="empty" style={{ padding: '24px 8px' }}>
                <span className="empty-text">{q ? `No notes match “${q}”.` : 'No notes yet.'}</span>
              </div>
            )}
          </div>
        </div>
        {selected ? (
          <NoteEditor key={selected.id} note={selected} />
        ) : (
          <div className="empty" style={{ alignSelf: 'center' }}>
            <NotebookPen size={28} />
            <div className="empty-title">No note selected</div>
            <div className="empty-text">Create a note to capture ideas. Everything saves automatically.</div>
            <button className="btn" onClick={() => void addNote()}>
              <Plus size={16} /> New note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
