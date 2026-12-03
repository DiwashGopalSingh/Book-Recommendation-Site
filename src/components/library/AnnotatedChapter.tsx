"use client";

import { Bookmark } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Passage = { chapter: number; paragraph: number; start: number; end: number; quote: string };
type Mark = Passage & { id: string; kind: "bookmark" | "highlight"; note: string };
type Props = {
  slug: string; chapter: number; paragraphs: string[]; fontClass: string;
  changeChapter: (index: number) => void;
};

function markedText(text: string, marks: Mark[]) {
  const ranges = marks.filter(m => m.kind === "highlight" && text.slice(m.start, m.end) === m.quote);
  if (!ranges.length) return text;
  const cuts = [...new Set([0, text.length, ...ranges.flatMap(m => [m.start, m.end])])].sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    const part = text.slice(start, end);
    return ranges.some(m => m.start <= start && m.end >= end)
      ? <mark key={start} className="rounded-sm bg-amber-200 text-stone-900">{part}</mark> : part;
  });
}

export function AnnotatedChapter({ slug, chapter, paragraphs, fontClass, changeChapter }: Props) {
  const url = "/api/reader-marks?slug=" + encodeURIComponent(slug);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [panel, setPanel] = useState(false);
  const [selection, setSelection] = useState<Passage | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<Mark | null>(null);
  const article = useRef<HTMLElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch(url, { cache: "no-store", signal });
    if (!res.ok) throw new Error("Could not load saved passages.");
    const data = await res.json();
    if (!signal?.aborted) setMarks(data.items);
  }, [url]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setMessage("Could not load saved passages. Reopen Saved passages to retry.");
    });
    return () => controller.abort();
  }, [load]);

  function scrollToMark(m: Mark) {
    const el = article.current?.querySelector<HTMLElement>(`[data-paragraph="${m.paragraph}"]`);
    if (!el || (m.kind === "highlight" && el.textContent?.slice(m.start, m.end) !== m.quote)) {
      setMessage("This edition has changed. Your saved passage is in Saved passages.");
      return;
    }
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "center" });
  }
  useEffect(() => {
    setSelection(null);
    setEditId(null);
    setNote("");
    const target = pending.current;
    if (target?.chapter !== chapter) return;
    const timer = window.setTimeout(() => { scrollToMark(target); pending.current = null; });
    return () => window.clearTimeout(timer);
  }, [chapter]);

  async function save(method: string, body: object, success: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error();
      await load();
      setSelection(null); setEditId(null); setNote(""); setMessage(success);
    } catch { setMessage("Could not update saved passages. Please try again."); }
    finally { setBusy(false); }
  }
  function capture() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) { setSelection(null); return; }
    const range = sel.getRangeAt(0);
    const anchor = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-paragraph]");
    const el = anchor(range.startContainer);
    if (!el || !article.current?.contains(el) || el !== anchor(range.endContainer)) {
      setSelection(null); setMessage("Select text within one paragraph."); return;
    }
    const quote = range.toString();
    if (!quote.trim() || quote.length > 4000) {
      setSelection(null); setMessage("Select up to 4,000 characters within one paragraph."); return;
    }
    const before = range.cloneRange();
    before.selectNodeContents(el); before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    setSelection({ chapter, paragraph: Number(el.dataset.paragraph), start, end: start + quote.length, quote });
    const existing = marks.find(m => m.kind === "highlight" && m.chapter === chapter &&
      m.paragraph === Number(el.dataset.paragraph) && m.start === start && m.quote === quote);
    if (existing) {
      setSelection(null); setPanel(true); setEditId(existing.id); setNote(existing.note);
    } else {
      setEditId(null); setNote(""); setPanel(false);
    }
    setMessage("");
  }
  const active = selection?.chapter === chapter ? selection : null;
  const button = "rounded border border-current/30 px-3 py-1 text-sm disabled:opacity-50";
  return <>
    <div className="sticky top-16 z-20 mb-4 rounded-lg border bg-[var(--paper)] p-2 text-[var(--ink)] shadow-sm">
      <button className={button} aria-expanded={panel} onClick={() => {
        setPanel(!panel); setSelection(null); setMessage("");
        if (!panel) void load().catch(() => setMessage("Could not load saved passages."));
      }}>Saved passages ({marks.length})</button>
      {active && <div className="mt-2 flex flex-wrap items-center gap-2">
        <input aria-label="Private highlight note" placeholder="Private note (optional)" maxLength={2000}
          value={note} onChange={e => setNote(e.target.value)} className="rounded border px-2 py-1 text-sm" />
        <button disabled={busy} className={button} onClick={() => void save("POST", { ...active, kind: "highlight", note }, "Highlight saved.")}>Save highlight</button>
        <button className={button} onClick={() => setSelection(null)}>Cancel</button>
      </div>}
      {panel && <div className="mt-2 max-h-[45vh] overflow-auto text-sm">
        {!marks.length && <p>Bookmark a paragraph or select text to highlight it.</p>}
        {marks.map(m => <div key={m.id} className="space-y-1 border-t py-2">
          <button className="block text-left underline" onClick={() => {
            setPanel(false);
            if (chapter === m.chapter) scrollToMark(m);
            else { pending.current = m; changeChapter(m.chapter); }
          }}>{m.kind === "bookmark" ? "Bookmark" : "Highlight"} · Chapter {m.chapter + 1}, paragraph {m.paragraph + 1}</button>
          <p className="line-clamp-3">{m.quote}</p>
          {m.note && <p className="whitespace-pre-wrap">{m.note}</p>}
          {editId === m.id ? <div>
            <textarea aria-label="Private passage note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
            <button disabled={busy} className={button} onClick={() => void save("PATCH", { id: m.id, note }, "Note saved.")}>Save note</button>
            <button className={button} onClick={() => setEditId(null)}>Cancel</button>
          </div> : <button className={button} onClick={() => { setEditId(m.id); setNote(m.note); }}>{m.note ? "Edit note" : "Add note"}</button>}
          <button disabled={busy} className={button} onClick={() => void save("DELETE", { id: m.id }, "Passage removed.")}>Remove</button>
        </div>)}
      </div>}
      <span role="status" className="ml-2 text-xs">{message}</span>
    </div>
    <article ref={article} onPointerUp={capture} onKeyUp={capture} className="space-y-6 sm:space-y-7">
      {paragraphs.map((text, i) => {
        const here = marks.filter(m => m.chapter === chapter && m.paragraph === i);
        const bookmark = here.find(m => m.kind === "bookmark");
        return <div key={i} className="relative pl-6">
          <button disabled={busy} aria-pressed={!!bookmark} aria-label={`${bookmark ? "Remove bookmark from" : "Bookmark"} paragraph ${i + 1}`}
            className="absolute left-0 top-1 rounded opacity-65 hover:opacity-100"
            onClick={() => bookmark ? void save("DELETE", { id: bookmark.id }, "Bookmark removed.") :
              void save("POST", { kind: "bookmark", chapter, paragraph: i, start: 0, end: 0, quote: text.slice(0, 160), note: "" }, "Bookmark saved.")}>
            <Bookmark size={17} fill={bookmark ? "currentColor" : "none"} />
          </button>
          <p data-paragraph={i} tabIndex={-1} className={`${fontClass} text-justify tracking-normal selection:bg-teal-500/30`}>
            {markedText(text, here)}
          </p>
        </div>;
      })}
    </article>
  </>;
}
