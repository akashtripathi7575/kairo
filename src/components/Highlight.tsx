/** Wraps case-insensitive matches of `query` in <mark>. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>))}
    </>
  );
}

/** A short excerpt around the first match (or the start). */
export function excerpt(body: string, query: string, max = 120): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  const q = query.trim().toLowerCase();
  let start = 0;
  if (q) {
    const i = flat.toLowerCase().indexOf(q);
    if (i > 40) start = i - 30;
  }
  const s = flat.slice(start, start + max);
  return (start > 0 ? '…' : '') + s + (start + max < flat.length ? '…' : '');
}
