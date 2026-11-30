import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Square, ChevronDown, LogOut, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { translateReply } from "@/lib/pukaar.functions";
import { URGENCY_ORDER, langName, type Urgency } from "@/lib/triage";
import { beep, createRecognition } from "@/lib/browser-speech";

export const Route = createFileRoute("/nurse")({
  head: () => ({
    meta: [
      { title: "Nurse Dashboard · Pukaar" },
      { name: "description", content: "Live ward requests sorted by urgency." },
      { property: "og:title", content: "Nurse Dashboard · Pukaar" },
      { property: "og:description", content: "Live ward requests sorted by urgency." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NurseGate,
});

// DEMO-ONLY staff login for the hackathon prototype. These credentials are public on purpose
// so judges can try the dashboard. A real deployment uses hospital staff accounts with
// server-side authentication and row-level security (see README roadmap).
const DEMO_STAFF = [
  { id: "N101", pin: "1234", name: "Nurse Priya" },
  { id: "N102", pin: "5678", name: "Nurse Anitha" },
];
const SESSION_KEY = "pukaar.staff";

function ssGet(k: string): string | null { try { return sessionStorage.getItem(k); } catch { return null; } }
function ssSet(k: string, v: string) { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } }
function ssDel(k: string) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } }

function NurseGate() {
  const [nurse, setNurse] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setNurse(ssGet(SESSION_KEY)); setReady(true); }, []);
  if (!ready) return null;
  if (!nurse) return <Login onLogin={(n) => { ssSet(SESSION_KEY, n); setNurse(n); }} />;
  return <NursePage nurse={nurse} onLogout={() => { ssDel(SESSION_KEY); setNurse(null); }} />;
}

function Login({ onLogin }: { onLogin: (name: string) => void }) {
  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const s = DEMO_STAFF.find((x) => x.id === id.trim().toUpperCase() && x.pin === pin.trim());
    if (!s) { setErr("Wrong Staff ID or PIN."); return; }
    onLogin(s.name);
  }
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-accent-foreground"><Lock className="h-6 w-6" /></div>
        <h1 className="mt-4 text-2xl font-extrabold">Nurse login</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ward 3 · Pukaar staff access</p>
        <form className="mt-5 flex flex-col gap-3" onSubmit={submit}>
          <label className="text-sm font-semibold">Staff ID
            <input value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" placeholder="e.g. N101"
              className="mt-1 w-full rounded-lg border-2 px-3 py-2 text-base" />
          </label>
          <label className="text-sm font-semibold">PIN
            <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" autoComplete="current-password"
              className="mt-1 w-full rounded-lg border-2 px-3 py-2 text-base" />
          </label>
          {err && <p role="alert" className="text-sm font-semibold text-urgent">{err}</p>}
          <button type="submit" className="mt-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground">Log in</button>
        </form>
        <p className="mt-4 rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">Demo access: Staff ID <b>N101</b>, PIN <b>1234</b></p>
      </div>
    </div>
  );
}

type Req = Tables<"requests">;
const KEY = ["requests"] as const;

async function fetchRequests(): Promise<Req[]> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data, error } = await supabase.from("requests").select("*").gte("created_at", since).order("created_at", { ascending: true }).limit(500);
  if (error) throw error;
  return data;
}

const minsAgo = (iso: string, now: number) => Math.floor((now - new Date(iso).getTime()) / 60000);

const DEMO = [
  { bed_id: "7", original_text: "ನನಗೆ ಎದೆ ನೋವು ಆಗ್ತಿದೆ, ಉಸಿರಾಡಲು ಕಷ್ಟ", detected_language: "kn-IN", english_translation: "I have chest pain, it's hard to breathe", category: "Emergency", urgency: "RED", short_summary: "Chest pain and breathing difficulty", ago: 1 },
  { bed_id: "3", original_text: "मुझे थोड़ा पानी चाहिए", detected_language: "hi-IN", english_translation: "I need some water", category: "Food-Water", urgency: "GREEN", short_summary: "Wants drinking water", ago: 6 },
  { bed_id: "5", original_text: "எனக்கு கழிப்பறைக்கு போக உதவி வேண்டும்", detected_language: "ta-IN", english_translation: "I need help going to the toilet", category: "Toilet-Mobility", urgency: "AMBER", short_summary: "Needs toilet assistance", ago: 4 },
  { bed_id: "9", original_text: "నా సెలైన్ డ్రిప్ అయిపోయింది", detected_language: "te-IN", english_translation: "My saline drip has finished", category: "Medication-IV", urgency: "AMBER", short_summary: "IV drip finished", ago: 12 },
  { bed_id: "2", original_text: "مجھے بہت تیز بخار ہے", detected_language: "ur-IN", english_translation: "I have a very high fever", category: "Other", urgency: "AMBER", short_summary: "High fever", ago: 8 },
  { bed_id: "4", original_text: "My pain is coming back, can I get my pain medicine?", detected_language: "en-IN", english_translation: "My pain is coming back, can I get my pain medicine?", category: "Pain", urgency: "AMBER", short_summary: "Requests pain medicine", ago: 3 },
] as const;

function NursePage({ nurse, onLogout }: { nurse: string; onLogout: () => void }) {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: KEY, queryFn: fetchRequests });
  const [now, setNow] = useState(() => Date.now());
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ch = supabase
      .channel(`nurse-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "requests" }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => void qc.invalidateQueries({ queryKey: KEY }), 150);
      })
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(ch); };
  }, [qc]);

  const active = useMemo(
    () => data.filter((r) => r.status !== "resolved").sort((a, b) =>
      URGENCY_ORDER[a.urgency as Urgency] - URGENCY_ORDER[b.urgency as Urgency] || a.created_at.localeCompare(b.created_at)),
    [data],
  );
  const history = useMemo(() => data.filter((r) => r.status === "resolved").sort((a, b) => (b.resolved_at ?? "").localeCompare(a.resolved_at ?? "")), [data]);
  const unackedRed = active.filter((r) => r.urgency === "RED" && r.status === "open");
  const escalated = unackedRed.filter((r) => now - new Date(r.created_at).getTime() > 2 * 60_000);

  // Beep every 2s while any RED is unacknowledged.
  const hasRed = unackedRed.length > 0;
  useEffect(() => {
    if (!hasRed) return;
    beep();
    const t = setInterval(beep, 2000);
    return () => clearInterval(t);
  }, [hasRed]);

  const painFlags = useMemo(() => {
    const s = new Set<string>();
    const counts: Record<string, number> = {};
    for (const r of data) if (r.category === "Pain" && now - new Date(r.created_at).getTime() < 3600_000) counts[r.bed_id] = (counts[r.bed_id] ?? 0) + 1;
    for (const [b, c] of Object.entries(counts)) if (c >= 3) s.add(b);
    return s;
  }, [data, now]);

  // Counts of open requests by urgency.
  const counts = useMemo(() => ({
    red: active.filter((r) => r.urgency === "RED").length,
    amber: active.filter((r) => r.urgency === "AMBER").length,
    green: active.filter((r) => r.urgency === "GREEN").length,
  }), [active]);

  async function update(id: string, patch: Partial<Req>) {
    qc.setQueryData<Req[]>(KEY, (old) => old?.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    await supabase.from("requests").update(patch).eq("id", id);
    void qc.invalidateQueries({ queryKey: KEY });
  }

  async function loadDemo() {
    await supabase.from("requests").insert(DEMO.map(({ ago, ...d }) => ({ ...d, created_at: new Date(Date.now() - ago * 60_000).toISOString() })));
    void qc.invalidateQueries({ queryKey: KEY });
  }
  async function clearAll() {
    if (!confirm("Delete all requests?")) return;
    await supabase.from("requests").delete().not("id", "is", null);
    void qc.invalidateQueries({ queryKey: KEY });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {escalated.map((r) => (
        <div key={r.id} role="alert" className="mb-3 animate-urgent rounded-2xl bg-urgent p-4 text-center text-xl font-extrabold text-urgent-foreground">
          ESCALATED: Bed {r.bed_id} — alerting head nurse/duty doctor
        </div>
      ))}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Nurse Dashboard · Ward 3</h1>
          <p className="mt-2 text-sm text-muted-foreground">Logged in as <b className="text-foreground">{nurse}</b></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void loadDemo()} className="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground">Load demo data</button>
          <button onClick={() => void clearAll()} className="rounded-xl border-2 px-4 py-2 font-semibold">Clear all</button>
          <button onClick={onLogout} className="flex items-center gap-1 rounded-xl border-2 px-4 py-2 font-semibold"><LogOut className="h-4 w-4" /> Log out</button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Open requests" value={String(active.length)} />
        <Stat label="Red (urgent)" value={String(counts.red)} tone="text-urgent" />
        <Stat label="Amber (soon)" value={String(counts.amber)} tone="text-warn" />
        <Stat label="Green (routine)" value={String(counts.green)} tone="text-calm" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {active.length === 0 && <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground lg:col-span-2">No open requests. Press "Load demo data" or open a bedside page.</p>}
        {active.map((r) => (
          <RequestCard key={r.id} r={r} now={now} nurse={nurse} painFlag={painFlags.has(r.bed_id)} onUpdate={update} />
        ))}
      </div>

      <div className="mt-8">
        <button onClick={() => setShowHistory((v) => !v)} className="flex items-center gap-2 text-lg font-bold">
          <ChevronDown className={`h-5 w-5 transition-transform ${showHistory ? "rotate-180" : ""}`} /> History ({history.length})
        </button>
        {showHistory && (
          <ul className="mt-3 divide-y rounded-2xl border">
            {history.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                <span><b>Bed {r.bed_id}</b> · {r.short_summary} <Badge u={r.urgency as Urgency} small /></span>
                <span className="text-muted-foreground">{r.claimed_by ?? "—"} · {r.resolved_at ? new Date(r.resolved_at).toLocaleTimeString() : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className={`mt-1 truncate text-2xl font-extrabold ${tone ?? ""}`}>{value}</div>
    </div>
  );
}

function Badge({ u, small }: { u: Urgency; small?: boolean }) {
  const cls = u === "RED" ? "bg-urgent text-urgent-foreground" : u === "AMBER" ? "bg-warn text-warn-foreground" : "bg-calm text-calm-foreground";
  return <span className={`inline-block rounded-full font-bold ${cls} ${small ? "px-2 text-xs" : "px-3 py-1 text-sm"}`}>{u}</span>;
}

function RequestCard({ r, now, nurse, painFlag, onUpdate }: { r: Req; now: number; nurse: string; painFlag: boolean; onUpdate: (id: string, p: Partial<Req>) => Promise<void> }) {
  const translate = useServerFn(translateReply);
  const [rec, setRec] = useState(false);
  const [replyLang, setReplyLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const recRef = useRef<ReturnType<typeof createRecognition>>(null);
  const textRef = useRef("");
  const wait = minsAgo(r.created_at, now);
  const red = r.urgency === "RED";
  const flashing = red && r.status === "open";

  async function sendReply(text: string) {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    const { translated } = await translate({ data: { text: t, targetLang: r.detected_language ?? "hi-IN" } }).catch(() => ({ translated: t }));
    await onUpdate(r.id, { nurse_reply_text: t, nurse_reply_translated: translated });
    setDraft("");
    setBusy(false);
  }

  function toggleMic() {
    if (rec) { recRef.current?.stop(); return; }
    const s = createRecognition(replyLang);
    if (!s) { setErr("Voice not supported — type your reply."); return; }
    setErr("");
    textRef.current = "";
    s.onresult = (e) => { let x = ""; for (let i = 0; i < e.results.length; i++) x += e.results[i]?.[0]?.transcript ?? ""; textRef.current = x; setDraft(x); };
    s.onerror = () => setErr("Didn't catch that.");
    s.onend = () => { setRec(false); if (textRef.current.trim()) void sendReply(textRef.current); };
    recRef.current = s;
    s.start();
    setRec(true);
  }

  return (
    <article data-testid="request-card" className={`rounded-2xl border-2 bg-card p-5 ${red ? "border-urgent" : "border-border"} ${flashing ? "animate-urgent" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-2xl font-extrabold">Bed {r.bed_id}</span>
            <Badge u={r.urgency as Urgency} />
          </div>
          <div className="mt-1 text-sm font-medium text-muted-foreground">{r.category}</div>
        </div>
        <div className={`shrink-0 text-right text-sm font-bold ${wait >= 10 ? "text-urgent" : "text-muted-foreground"}`}>waiting {wait} min</div>
      </div>
      <p className="mt-3 text-lg font-bold">{r.short_summary || r.english_translation}</p>
      {r.english_translation && r.english_translation !== r.short_summary && <p className="text-sm text-muted-foreground">{r.english_translation}</p>}
      <p className="mt-2 rounded-lg bg-secondary px-3 py-2 text-sm">
        <span className="mr-2 rounded bg-background px-1.5 py-0.5 text-xs font-semibold">{langName(r.detected_language)}</span>{r.original_text}
      </p>
      {painFlag && <p className="mt-2 rounded-lg bg-flag px-3 py-2 text-sm font-semibold">⚠️ Repeated pain requests — consider informing doctor</p>}
      {r.claimed_by && <p className="mt-2 text-sm font-semibold text-calm">✓ {r.claimed_by} is on the way</p>}
      {r.nurse_reply_text && <p className="mt-1 text-sm text-muted-foreground">Reply: “{r.nurse_reply_text}” → {r.nurse_reply_translated}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {r.status === "open" && (
          <button onClick={() => void onUpdate(r.id, { status: "on_the_way", claimed_by: nurse || "Nurse", acknowledged_at: new Date().toISOString() })}
            className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground">On my way</button>
        )}
        <button onClick={() => void onUpdate(r.id, { status: "resolved", resolved_at: new Date().toISOString(), acknowledged_at: r.acknowledged_at ?? new Date().toISOString() })}
          className="rounded-xl border-2 px-5 py-2.5 font-bold">Resolved</button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button onClick={toggleMic} disabled={busy} aria-label="Reply by voice"
          className={`flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold ${rec ? "bg-urgent text-urgent-foreground" : "bg-accent text-accent-foreground"}`}>
          {rec ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {rec ? "Stop" : "Reply by voice"}
        </button>
        <select value={replyLang} onChange={(e) => setReplyLang(e.target.value as "en-IN" | "hi-IN")} className="rounded-lg border px-2 py-2 text-sm" aria-label="Reply language">
          <option value="en-IN">EN</option><option value="hi-IN">HI</option>
        </select>
        <form className="flex min-w-0 flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); void sendReply(draft); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="or type a reply" className="min-w-0 flex-1 rounded-lg border px-2 py-2 text-sm" />
          <button disabled={busy} className="rounded-lg border px-3 text-sm font-semibold">{busy ? "…" : "Send"}</button>
        </form>
      </div>
      {err && <p className="mt-1 text-xs text-urgent">{err}</p>}
    </article>
  );
}
