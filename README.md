# Pukaar — voice-first nurse call for Indian hospital wards

**Get the help needed, no matter the language.**

Live demo: https://pukaar-nurse-call.lovable.app
Built for the Scaler × Wispr Flow "Build for Bharat" hackathon (theme: Healthcare access).

## The problem

In crowded Indian government hospital wards, one nurse may be responsible for 20 to 50 patients, and many wards have no working call bell. A relative has to walk to the nurse station and explain the problem, often in a language the nurse doesn't speak. A patient who needs water and a patient with chest pain reach the nurse the same way: whoever arrives first is seen first.

## What Pukaar does

1. **Patient speaks.** A QR code on each bed opens a page on any phone, with no app and no login. The patient presses one big button and speaks in Hindi, Kannada, Tamil, Telugu, Malayalam, Marathi, Bengali, Urdu or English, or taps Water, Toilet, Pain or Emergency.
2. **AI understands.** The request is translated to English and rated RED, AMBER or GREEN.
3. **Nurse responds.** The nurse dashboard shows requests live, most urgent first. The nurse taps "On my way" or replies by voice, and the patient hears the update spoken in their own language.

### Features
- Bedside page fully localized: button labels, typing box and spoken status in the patient's language
- Live nurse dashboard (realtime), sorted by urgency, then waiting time
- Counts of open RED, AMBER and GREEN requests
- RED cards flash and beep until acknowledged; live wait timers turn red after 10 minutes
- Escalation banner when a RED request is unanswered for 2 minutes
- "On my way" shows which nurse claimed the call
- Two-way voice: the nurse's reply is translated and spoken to the patient
- Pattern alert: 3+ pain requests from one bed within an hour
- Bed QR codes, demo data, and a staff login for the dashboard

### Safety
- **The AI can never downgrade an emergency.** After the AI answers, a deterministic keyword check in several languages (chest pain, breathlessness, bleeding, fall, unconsciousness, ...) forces RED.
- **No call is ever lost.** If the AI fails, the request is still saved as AMBER with the raw text.
- Patient text is treated only as data, never as instructions to the AI.
- No patient names are stored, only ward and bed. Requests are rate-limited per bed.

## How it works

| Part | Technology |
|---|---|
| Speech to text and text to speech | Browser Web Speech API (best in Google Chrome) |
| Translation and urgency rating | LLM via Lovable AI, called from server functions (no keys in the browser) |
| Live updates | Lovable Cloud (Postgres + realtime) |
| App | TanStack Start, React, TypeScript, Tailwind CSS |

## Try it

1. Open the live demo in **Google Chrome**.
2. **Open Nurse Dashboard** and log in with the demo staff account: Staff ID `N101`, PIN `1234`. Press **Load demo data**.
3. In another tab or on your phone, **Open Bedside (Bed 7)**, pick a language, press the button and speak.
4. Watch the request appear on the dashboard. Tap **On my way** and listen on the bedside tab.

## Run locally

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Prototype limits (honest notes)
- The staff login is a **demo gate** with public demo credentials. Database access rules are open for the demo.
- Speech recognition accuracy drops in noisy wards; quick-tap buttons and typing are the backup.

## Roadmap
- Real staff accounts, roles (nurse / admin) and row-level security
- Signed, regenerable QR tokens per bed
- Audio stored only for RED requests, with hospital-set retention and legal hold
- ESP32 one-button bedside device with mic and speaker, for patients without phones
- Missed-call / IVR mode for basic feature phones
- Nurse alerts on mobile during rounds
