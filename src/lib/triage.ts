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
// Note: generic "pain" words are deliberately NOT here (only chest pain), so ordinary pain stays AMBER.
export const EMERGENCY_KEYWORDS: string[] = [
  // English
  "chest pain", "can't breathe", "cant breathe", "cannot breathe", "not breathing", "breathless",
  "bleeding", "blood", "fell", "fall", "fallen", "faint", "fainted", "unconscious", "seizure",
  "fits", "unresponsive", "confused", "emergency", "heart attack", "choking",
  // Hindi / Hinglish
  "saans", "sans nahi", "सांस", "साँस", "सीने में दर्द", "छाती में दर्द", "खून", "गिर", "बेहोश", "दौरा",
  // Kannada
  "ಎದೆ ನೋವು", "ಉಸಿರು", "ರಕ್ತ", "ಬಿದ್ದ", "ಪ್ರಜ್ಞೆ",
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

type PhraseKey = "sent" | "onTheWay" | "pressSpeak" | "listening" | "send" | "sending" | "typeInstead" | "placeholder";

// Pre-translated phrases shown and spoken at the bedside, one per language.
export const PHRASES: Record<PhraseKey, Record<LangCode, string>> = {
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
  pressSpeak: {
    "hi-IN": "दबाएं और बोलें",
    "kn-IN": "ಒತ್ತಿ ಮಾತನಾಡಿ",
    "ta-IN": "அழுத்தி பேசுங்கள்",
    "te-IN": "నొక్కి మాట్లాడండి",
    "ml-IN": "അമർത്തി സംസാരിക്കൂ",
    "mr-IN": "दाबा आणि बोला",
    "bn-IN": "চাপুন এবং বলুন",
    "ur-IN": "دبائیں اور بولیں",
    "en-IN": "Press and Speak",
  },
  listening: {
    "hi-IN": "सुन रहे हैं… रोकने के लिए दबाएं",
    "kn-IN": "ಕೇಳುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ",
    "ta-IN": "கேட்கிறது… நிறுத்த அழுத்தவும்",
    "te-IN": "వింటోంది… ఆపడానికి నొక్కండి",
    "ml-IN": "കേൾക്കുന്നു… നിർത്താൻ അമർത്തുക",
    "mr-IN": "ऐकत आहे… थांबवण्यासाठी दाबा",
    "bn-IN": "শুনছি… থামাতে চাপুন",
    "ur-IN": "سن رہے ہیں… روکنے کے لیے دبائیں",
    "en-IN": "Listening… tap to stop",
  },
  send: {
    "hi-IN": "भेजें",
    "kn-IN": "ಕಳುಹಿಸಿ",
    "ta-IN": "அனுப்பு",
    "te-IN": "పంపండి",
    "ml-IN": "അയയ്ക്കുക",
    "mr-IN": "पाठवा",
    "bn-IN": "পাঠান",
    "ur-IN": "بھیجیں",
    "en-IN": "Send",
  },
  sending: {
    "hi-IN": "भेज रहे हैं…",
    "kn-IN": "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
    "ta-IN": "அனுப்பப்படுகிறது…",
    "te-IN": "పంపుతోంది…",
    "ml-IN": "അയയ്ക്കുന്നു…",
    "mr-IN": "पाठवत आहे…",
    "bn-IN": "পাঠানো হচ্ছে…",
    "ur-IN": "بھیج رہے ہیں…",
    "en-IN": "Sending…",
  },
  typeInstead: {
    "hi-IN": "लिखकर भेजें",
    "kn-IN": "ಟೈಪ್ ಮಾಡಿ ಕಳುಹಿಸಿ",
    "ta-IN": "தட்டச்சு செய்து அனுப்புங்கள்",
    "te-IN": "టైప్ చేసి పంపండి",
    "ml-IN": "ടൈപ്പ് ചെയ്ത് അയയ്ക്കുക",
    "mr-IN": "टाइप करून पाठवा",
    "bn-IN": "টাইপ করে পাঠান",
    "ur-IN": "لکھ کر بھیجیں",
    "en-IN": "Type instead",
  },
  placeholder: {
    "hi-IN": "अपनी ज़रूरत लिखें…",
    "kn-IN": "ನಿಮ್ಮ ಅಗತ್ಯವನ್ನು ಬರೆಯಿರಿ…",
    "ta-IN": "உங்கள் தேவையை எழுதுங்கள்…",
    "te-IN": "మీ అవసరం రాయండి…",
    "ml-IN": "നിങ്ങളുടെ ആവശ്യം എഴുതുക…",
    "mr-IN": "तुमची गरज लिहा…",
    "bn-IN": "আপনার প্রয়োজন লিখুন…",
    "ur-IN": "اپنی ضرورت لکھیں…",
    "en-IN": "Type your need…",
  },
};
