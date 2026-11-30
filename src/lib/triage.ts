// Shared, client-safe triage helpers for Pukaar.

export const LANGUAGES = [
  { code: "hi-IN", label: "Auto/हिंदी", name: "Hindi" },
  { code: "kn-IN", label: "ಕನ್ನಡ", name: "Kannada" },
  { code: "ta-IN", label: "தமிழ்", name: "Tamil" },
  { code: "te-IN", label: "తెలుగు", name: "Telugu" },
  { code: "ml-IN", label: "മലയാളം", name: "Malayalam" },
  { code: "mr-IN", label: "मराठी", name: "Marathi" },
  { code: "bn-IN", label: "বাংলা", name: "Bengali" },
  { code: "ur-IN", label: "اردو", name: "Urdu" },
  { code: "en-IN", label: "English", name: "English" },
] as const;

export type LangCode = (typeof LANGUAGES)[number]["code"];

export const CATEGORIES = [
  "Emergency",
  "Pain",
  "Breathing",
  "Medication-IV",
  "Toilet-Mobility",
  "Food-Water",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];
export type Urgency = "RED" | "AMBER" | "GREEN";

export function langName(code: string | null | undefined): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code ?? "Unknown";
}

// Deterministic safety net: any match forces RED, so the AI can never downgrade an emergency.
export const EMERGENCY_KEYWORDS: string[] = [
  // English
  "chest pain", "can't breathe", "cant breathe", "cannot breathe", "not breathing", "breathless",
  "bleeding", "blood", "fell", "fall", "fallen", "faint", "fainted", "unconscious", "seizure",
  "fits", "unresponsive", "confused", "emergency", "heart attack", "choking",
  // Hindi / Hinglish
  "saans", "sans nahi", "सांस", "साँस", "सीने में दर्द", "छाती में दर्द", "खून", "गिर", "बेहोश", "दौरा",
  // Kannada
  "ಎದೆ ನೋವು", "ನೋವು", "ಉಸಿರು", "ರಕ್ತ", "ಬಿದ್ದ", "ಪ್ರಜ್ಞೆ",
  // Tamil
  "மார்பு வலி", "மூச்சு", "இரத்தம்", "ரத்தம்", "விழுந்", "மயக்க",
  // Telugu
  "ఛాతీ నొప్పి", "ఊపిరి", "రక్తం", "పడిపో", "స్పృహ",
];

export function hasEmergencyKeyword(text: string): boolean {
  const t = text.toLowerCase();
  return EMERGENCY_KEYWORDS.some((k) => t.includes(k.toLowerCase()));
}

export interface Classification {
  detected_language: string;
  english_translation: string;
  category: Category;
  urgency: Urgency;
  short_summary: string;
}

/** Applies the keyword override on top of an AI (or fallback) result. */
export function applySafetyOverride(original: string, c: Classification): Classification {
  const hay = `${original} ${c.english_translation}`;
  if (hasEmergencyKeyword(hay) && c.urgency !== "RED") {
    return { ...c, urgency: "RED" };
  }
  return c;
}

/** Used when the AI call fails: never lose a call. */
export function fallbackClassification(original: string, lang: string): Classification {
  return applySafetyOverride(original, {
    detected_language: lang,
    english_translation: original,
    category: "Other",
    urgency: "AMBER",
    short_summary: original.slice(0, 60),
  });
}

export const URGENCY_ORDER: Record<Urgency, number> = { RED: 0, AMBER: 1, GREEN: 2 };

/** Max 3 requests per bed per 5 minutes. Returns true when a new request is allowed. */
export function canSend(timestamps: number[], now: number, max = 3, windowMs = 5 * 60_000): boolean {
  return timestamps.filter((t) => now - t < windowMs).length < max;
}

// Pre-translated status phrases spoken at the bedside.
export const PHRASES: Record<"sent" | "onTheWay", Record<LangCode, string>> = {
  sent: {
    "hi-IN": "अनुरोध भेज दिया गया है, नर्स आ रही हैं",
    "kn-IN": "ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ, ನರ್ಸ್ ಬರುತ್ತಿದ್ದಾರೆ",
    "ta-IN": "கோரிக்கை அனுப்பப்பட்டது, செவிலியர் வருகிறார்",
    "te-IN": "అభ్యర్థన పంపబడింది, నర్సు వస్తున్నారు",
    "ml-IN": "അഭ്യർത്ഥന അയച്ചു, നഴ്സ് വരുന്നു",
    "mr-IN": "विनंती पाठवली आहे, नर्स येत आहेत",
    "bn-IN": "অনুরোধ পাঠানো হয়েছে, নার্স আসছেন",
    "ur-IN": "درخواست بھیج دی گئی ہے، نرس آ رہی ہیں",
    "en-IN": "Request sent, a nurse is coming",
  },
  onTheWay: {
    "hi-IN": "नर्स रास्ते में हैं",
    "kn-IN": "ನರ್ಸ್ ದಾರಿಯಲ್ಲಿದ್ದಾರೆ",
    "ta-IN": "செவிலியர் வந்து கொண்டிருக்கிறார்",
    "te-IN": "నర్సు దారిలో ఉన్నారు",
    "ml-IN": "നഴ്സ് വഴിയിലാണ്",
    "mr-IN": "नर्स वाटेत आहेत",
    "bn-IN": "নার্স পথে আছেন",
    "ur-IN": "نرس راستے میں ہیں",
    "en-IN": "Nurse is on the way",
  },
};
