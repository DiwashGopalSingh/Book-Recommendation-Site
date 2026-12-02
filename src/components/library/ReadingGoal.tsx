"use client";

import { useEffect, useRef, useState } from "react";

interface Goal { target: number; completed: number; deadline: string }
const inputStyle = "block mt-1 rounded-md border border-stone-300 px-3 py-2";
const buttonStyle = "rounded-md border border-stone-300 px-3 py-2 text-sm";

export function ReadingGoal() {
  const [goal, setGoal] = useState<Goal | null | undefined>();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    async function refresh() {
      const request = ++revision.current;
      try {
        const response = await fetch("/api/reading-goal", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (request === revision.current) { setGoal(data.goal); setError(""); }
      } catch {
        if (request === revision.current) setError("Could not load your reading goal. Refresh to try again.");
      }
    }
    void refresh();
    window.addEventListener("shelf-updated", refresh);
    return () => { revision.current++; window.removeEventListener("shelf-updated", refresh); };
  }, []);

  async function save(method: "PUT" | "DELETE") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reading-goal", {
        method, headers: { "Content-Type": "application/json" },
        body: method === "PUT" ? JSON.stringify({ target: Number(target), deadline }) : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update your goal.");
      revision.current++;
      setGoal(data.goal);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your goal.");
    } finally { setBusy(false); }
  }

  return <section className="mx-auto max-w-6xl px-4 py-5">
    <div className="rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="font-serif text-2xl font-semibold">Private reading goal</h2>
      {error && <p role="alert" className="my-2 text-red-700">{error}</p>}
      {goal && <div className="my-3">
        <p>{goal.completed} of {goal.target} books · Due {goal.deadline} (UTC)</p>
        <progress aria-label="Books finished toward goal" value={Math.min(goal.completed, goal.target)} max={goal.target}
          className="my-2 block w-full max-w-md accent-teal-700" />
        {goal.completed >= goal.target ? <p>Goal reached!</p> : goal.deadline < today && <p>Goal ended.</p>}
      </div>}
      {editing ? <form className="mt-3 space-y-3" onSubmit={event => { event.preventDefault(); void save("PUT"); }}>
        <p className="text-sm text-stone-600">Books you mark as Read from the start of this goal through the deadline count toward it.</p>
        <label className="block">Number of books<input type="number" min="1" max="10000" required value={target}
          onChange={event => setTarget(event.target.value)} className={inputStyle} /></label>
        <label className="block">Deadline (UTC)<input type="date" min={today} required value={deadline}
          onChange={event => setDeadline(event.target.value)} className={inputStyle} /></label>
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} className={buttonStyle}>Save goal</button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)} className={buttonStyle}>Cancel</button>
          {goal && <button type="button" disabled={busy} onClick={() => void save("DELETE")} className={buttonStyle}>Remove goal</button>}
        </div>
      </form> : goal !== undefined && <button className={buttonStyle + " mt-2"} onClick={() => {
        setTarget(String(goal?.target ?? 6)); setDeadline(goal?.deadline ?? ""); setEditing(true);
      }}>{goal ? "Edit goal" : "Set a reading goal"}</button>}
    </div>
  </section>;
}
