import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { classifyRequest } from "@/lib/pukaar.functions";
import { LANGUAGES, PHRASES, canSend, applySafetyOverride, type LangCode, type Category, type Urgency } from "@/lib/triage";
import { createRecognition, lsGet, lsSet, speak } from "@/lib/browser-speech";

export const Route = createFileRoute("/bed/$bedId")({
  head: ({ params }) => ({
    meta: [
      { title: `Bed ${params.bedId} · Pukaar` },
      { name: "description", content: "Press and speak to call your nurse." },
      { property: "og:title", content: `Bed ${params.bedId} · Pukaar` },
      { property: "og:description", content: "Press and speak to call your nurse." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BedPage,
});

const QUICK: { emoji: string; label: string; text: string; category: Category; urgency: Urgency; emergency?: boolean }[] = [
  { emoji: "💧", label: "Water", text: "I need water", category: "Food-Water", urgency: "GREEN" },
  { emoji: "🚻", label: "Toilet", text: "I need help going to the toilet", category: "Toilet-Mobility", urgency: "AMBER" },
  { emoji: "😣", label: "Pain", text: "I am in pain", category: "Pain", urgency: "AMBER" },
  { emoji: "🆘", label: "Emergency", text: "EMERGENCY — patient pressed the emergency button", category: "Emergency", urgency: "RED", emergency: true },
];

type Status = "idle" | "sending" | "open" | "on_the_way" | "resolved";

function BedPage() {
  const { bedId } = Route.useParams();
  const classify = useServerFn(classifyRequest);
  const [lang, setLang] = useState<LangCode>("hi-IN");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [typed, setTyped] = useState("");
  const [showType, setShowType] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [claimedBy, setClaimedBy] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const recRef = useRef<ReturnType<typeof createRecognition>>(null);
  const finalRef = useRef("");
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => {
    const saved = lsGet("pukaar.lang");
    if (saved && LANGUAGES.some((l) => l.code === saved)) setLang(saved as LangCode);
  }, []);

  // Live updates for this bed's latest request.
  useEffect(() => {
    if (!requestId) return;
    const ch = supabase
      .channel(`req-${requestId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "requests", filter: `id=eq.${requestId}` }, (payload) => {
        const row = payload.new as { status: Status; claimed_by: string | null; nurse_reply_translated: string | null };
        const old = payload.old as { status?: Status; nurse_reply_translated?: string | null };
        setStatus((prev) => {
          if (row.status === "on_the_way" && prev !== "on_the_way") speak(PHRASES.onTheWay[langRef.current], langRef.current);
          return row.status;
        });
        setClaimedBy(row.claimed_by);
        if (row.nurse_reply_translated && row.nurse_reply_translated !== old.nurse_reply_translated) {
          setReply(row.nurse_reply_translated);
          speak(row.nurse_reply_translated, langRef.current);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [requestId]);

  function pickLang(code: LangCode) {
    setLang(code);
    lsSet("pukaar.lang", code);
  }

  function rateOk(): boolean {
    const key = `pukaar.sent.${bedId}`;
    let list: number[] = [];
    try { list = JSON.parse(lsGet(key) ?? "[]") as number[]; } catch { list = []; }
    const now = Date.now();
    if (!canSend(list, now)) {
      setError(`${PHRASES.sent[lang]} ✓`);
      return false;
    }
    lsSet(key, JSON.stringify([...list.filter((t) => now - t < 5 * 60_000), now]));
    return true;
  }

  async function send(text: string, quick?: (typeof QUICK)[number]) {
    const clean = text.trim();
    if (!clean || status === "sending") return;
    setError("");
    if (!rateOk()) return;
    setStatus("sending");
    setReply(null);
    setClaimedBy(null);
    let c;
    if (quick) {
      c = applySafetyOverride(clean, { detected_language: lang, english_translation: clean, category: quick.category, urgency: quick.urgency, short_summary: quick.label === "Emergency" ? "EMERGENCY button pressed" : quick.text });
    } else {
      try {
        c = await classify({ data: { text: clean, lang } });
      } catch {
        c = { detected_language: lang, english_translation: clean, category: "Other" as const, urgency: "AMBER" as const, short_summary: clean.slice(0, 60) };
      }
    }
    const { data, error: err } = await supabase
      .from("requests")
      .insert({ bed_id: bedId, original_text: clean, detected_language: c.detected_language || lang, english_translation: c.english_translation, category: c.category, urgency: c.urgency, short_summary: c.short_summary })
      .select("id")
      .single();
    if (err || !data) {
      setStatus("idle");
      setError("Could not send. Please press again.");
      return;
    }
    setRequestId(data.id);
    setStatus("open");
    setTranscript("");
    setTyped("");
    speak(PHRASES.sent[lang], lang);
  }

  function toggleMic() {
    if (listening) { recRef.current?.stop(); return; }
    const rec = createRecognition(lang);
    if (!rec) {
      setError("Voice is not supported in this browser. Please use Google Chrome, or tap a button below / type instead.");
      setShowType(true);
      return;
    }
    setError("");
    finalRef.current = "";
    setTranscript("");
    rec.onresult = (e) => {
      let s = "";
      for (let i = 0; i < e.results.length; i++) s += e.results[i]?.[0]?.transcript ?? "";
      finalRef.current = s;
      setTranscript(s);
    };
    rec.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Microphone permission denied. Allow the mic, or type instead." : "Didn't catch that. Please try again.");
    };
    rec.onend = () => {
      setListening(false);
      if (finalRef.current.trim()) void send(finalRef.current);
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  const card =
    status === "sending" ? { cls: "bg-accent text-accent-foreground", t: PHRASES.sending[lang] }
    : status === "open" ? { cls: "bg-accent text-accent-foreground", t: PHRASES.sent[lang] }
    : status === "on_the_way" ? { cls: "bg-calm text-calm-foreground", t: `${PHRASES.onTheWay[lang]}${claimedBy ? ` — ${claimedBy}` : ""}` }
    : status === "resolved" ? { cls: "bg-secondary text-secondary-foreground", t: "✓" }
    : null;

  const isRtl = lang === "ur-IN";

  return (
    <div className="mx-auto max-w-md px-4 py-6">
      <h1 className="text-center text-3xl font-extrabold">Ward 3 · Bed {bedId}</h1>

      <div className="mt-5 flex flex-wrap justify-center gap-2" role="group" aria-label="Language">
        {LANGUAGES.map((l) => (
          <button key={l.code} onClick={() => pickLang(l.code)} aria-pressed={lang === l.code}
            className={`rounded-full border-2 px-4 py-2 text-base font-semibold ${lang === l.code ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"}`}>
            {l.label}
          </button>
        ))}
      </div>

      <div className="mt-8 flex flex-col items-center">
        <button onClick={toggleMic} aria-label={PHRASES.pressSpeak[lang]} dir={isRtl ? "rtl" : "ltr"}
          className={`flex h-56 w-56 flex-col items-center justify-center rounded-full px-6 text-center text-primary-foreground shadow-2xl transition-transform active:scale-95 ${listening ? "animate-urgent bg-urgent" : "bg-primary"}`}>
          {listening ? <Square className="h-16 w-16" /> : <Mic className="h-20 w-20" />}
          <span className="mt-3 text-xl font-bold leading-snug">{listening ? PHRASES.listening[lang] : PHRASES.pressSpeak[lang]}</span>
        </button>
        {transcript && <p className="mt-4 rounded-xl bg-secondary px-4 py-3 text-center text-lg">“{transcript}”</p>}
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border-2 border-warn bg-flag p-3 text-center font-semibold">{error}</p>}

      {card && (
        <div className={`mt-6 rounded-2xl p-5 text-center text-2xl font-bold ${card.cls}`} data-testid="status-card">
          {card.t}
          {reply && <p className="mt-3 text-xl font-medium">🗣️ {reply}</p>}
        </div>
      )}

      <div className="mt-8 grid grid-cols-2 gap-3">
        {QUICK.map((q) => (
          <button key={q.label} onClick={() => void send(q.text, q)}
            className={`flex flex-col items-center rounded-2xl border-2 p-5 text-xl font-bold ${q.emergency ? "border-urgent bg-urgent text-urgent-foreground" : "border-border bg-card"}`}>
            <span className="text-4xl" aria-hidden>{q.emoji}</span>
            {q.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {!showType ? (
          <button onClick={() => setShowType(true)} className="w-full rounded-xl py-3 text-lg font-semibold text-primary underline">{PHRASES.typeInstead[lang]}</button>
        ) : (
          <form className="flex gap-2" dir={isRtl ? "rtl" : "ltr"} onSubmit={(e) => { e.preventDefault(); void send(typed); }}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={PHRASES.placeholder[lang]} aria-label={PHRASES.placeholder[lang]}
              className="min-w-0 flex-1 rounded-xl border-2 px-4 py-3 text-lg" />
            <button type="submit" aria-label={PHRASES.send[lang]} className="flex items-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground">
              <Send className="h-5 w-5" />{PHRASES.send[lang]}
            </button>
          </form>
        )}
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">Requests are recorded for your safety.</p>
    </div>
  );
}
