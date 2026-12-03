"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Entry { slug: string; title: string; chapter: number }

export function ContinueReading({ slug }: { slug?: string }) {
  const [items, setItems] = useState<Entry[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/reading-progress" + (slug ? "?slug=" + encodeURIComponent(slug) : ""), {
          signal: controller.signal, cache: "no-store",
        });
        const data = response.ok ? await response.json() : { items: [] };
        if (!controller.signal.aborted) setItems(data.items);
      } catch { /* The reader link remains available if progress cannot load. */ }
    };
    void load();
    window.addEventListener("pageshow", load);
    return () => { controller.abort(); window.removeEventListener("pageshow", load); };
  }, [slug]);
  const entry = items.find(item => item.slug === slug);
  if (slug) return <Link className="block rounded-lg bg-teal-700 px-4 py-2 text-center text-white" href={`/book/${slug}/read`}>
    {entry ? `Resume chapter ${entry.chapter + 1}` : "Read on Padhante"}
  </Link>;
  if (!items.length) return null;
  return <section className="mx-auto max-w-6xl px-4 py-5">
    <h2 className="font-serif text-2xl font-semibold">Continue reading</h2>
    <ul className="mt-2 flex flex-wrap gap-3">{items.map(item =>
      <li key={item.slug}><Link className="block rounded-lg border bg-white px-4 py-2 text-teal-800" href={`/book/${item.slug}/read`}>
        <strong>{item.title}</strong> · Resume chapter {item.chapter + 1}
      </Link></li>)}</ul>
  </section>;
}
