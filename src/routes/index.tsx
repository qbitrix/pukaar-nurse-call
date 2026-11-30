import { createFileRoute, Link } from "@tanstack/react-router";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Mic, Languages, BellRing } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pukaar — Speak in your language" },
      { name: "description", content: "Voice-first, multilingual nurse call for Indian hospital wards." },
      { property: "og:title", content: "Pukaar — Speak in your language" },
      { property: "og:description", content: "The right patient gets the nurse first." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  { icon: Mic, title: "Patient speaks", text: "Press one big button and speak in Hindi, Kannada, Tamil or 6 more languages." },
  { icon: Languages, title: "AI understands", text: "Pukaar translates to English and rates urgency: red, amber or green." },
  { icon: BellRing, title: "Nurse responds", text: "The most urgent bed rises to the top. The reply is spoken back in the patient's language." },
];

function Index() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <div className="mx-auto max-w-5xl px-5 py-12">
      <section className="text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Nurse call · Ward 3</p>
        <h1 className="mt-3 text-6xl font-extrabold tracking-tight text-foreground sm:text-7xl">Pukaar</h1>
        <p className="mx-auto mt-4 max-w-2xl text-xl text-muted-foreground sm:text-2xl">
          Speak in your language. The right patient gets the nurse first.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-4 sm:flex-row">
          <Link to="/bed/$bedId" params={{ bedId: "7" }} className="rounded-2xl bg-primary px-8 py-5 text-lg font-bold text-primary-foreground shadow-lg hover:bg-primary/90">
            Open Bedside (Bed 7)
          </Link>
          <Link to="/nurse" className="rounded-2xl border-2 border-primary bg-background px-8 py-5 text-lg font-bold text-primary hover:bg-accent">
            Open Nurse Dashboard
          </Link>
        </div>
      </section>

      <section className="mt-16 grid gap-5 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="rounded-2xl border bg-card p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <s.icon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">{i + 1}. {s.title}</h3>
            <p className="mt-1 text-muted-foreground">{s.text}</p>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-bold">Bed QR codes</h2>
        <p className="mt-1 text-muted-foreground">Print and stick one at each bed. Scanning opens that bed's call page.</p>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => (
            <Link key={n} to="/bed/$bedId" params={{ bedId: n }} className="flex flex-col items-center rounded-2xl border bg-card p-4 hover:border-primary">
              {origin ? <QRCodeSVG value={`${origin}/bed/${n}`} size={120} /> : <div className="h-[120px] w-[120px] rounded bg-muted" />}
              <span className="mt-3 font-bold">Bed {n}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
