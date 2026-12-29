import re


_GUJARATI = re.compile(r"[\u0A80-\u0AFF]")
_HINDI = re.compile(r"[\u0900-\u097F]")


def detect_message_language(message: str) -> str:
    """Detect Gujarati/Hindi scripts and common romanized words; preserve code-switching."""
    if _GUJARATI.search(message):
        return "Gujarati"
    if _HINDI.search(message):
        return "Hindi"
    words = re.findall(r"[a-z]+", message.casefold())
    gujarati_words = {"kem", "cho", "chhe", "che", "shu", "su", "mare", "tane", "mane", "aapde", "have", "nathi", "thay", "thai", "joi", "aapo", "karo", "karvu", "krvu", "pela", "pachi", "sathe", "jode", "eni", "ene", "aavu", "samjavo", "barabar"}
    hindi_words = {"kya", "hai", "hain", "mujhe", "tum", "aap", "kaise", "karna", "chahiye", "mera", "meri", "kyun", "nahi", "abhi", "batao", "theek", "accha"}
    gu_count = sum(word in gujarati_words for word in words)
    hi_count = sum(word in hindi_words for word in words)
    if "gujarati" in words or "guj" in words:
        return "Gujarati with natural English code-switching"
    if "hindi" in words:
        return "Hindi with natural English code-switching"
    if gu_count >= 2 and gu_count > hi_count:
        return "Romanized Gujarati with natural English code-switching"
    if hi_count >= 2 and hi_count > gu_count:
        return "Romanized Hindi with natural English code-switching"
    if gu_count or hi_count:
        return "The user's current mixed language; mirror their wording and code-switching"
    return "English unless the surrounding conversation clearly establishes another language"


def detect_tts_language(text: str) -> str:
    """Select the speech voice from NOVA's actual response text."""
    detected = detect_message_language(text)
    if "Gujarati" in detected:
        return "gu"
    if "Hindi" in detected:
        return "hi"
    return "en"


def detect_tone_cue(message: str) -> str:
    """Return a cautious conversational cue, never a psychological assessment."""
    text = message.casefold()
    cues = {
        "frustrated or dissatisfied": ("angry", "frustrated", "irritated", "bekar", "કંટાળો", "ગુસ્સો", "ખરાબ"),
        "confused or seeking clarification": ("confused", "don't understand", "samajh nathi", "સમજાતું નથી", "સમજાતું નથી"),
        "positive or excited": ("excited", "awesome", "great", "happy", "mast", "સરસ", "ખુશ"),
        "possibly urgent": ("urgent", "emergency", "asap", "immediately", "તાત્કાલિક"),
    }
    for cue, terms in cues.items():
        if any(term in text for term in terms):
            return cue
    return "no strong tone cue detected; do not assume the user's emotional state"


def build_interaction_guidance(message: str, persona) -> str:
    language = detect_message_language(message)
    style = {
        "balanced": "Be naturally conversational, clear, capable, and appropriately warm.",
        "friendly": "Use a friendly, approachable, relaxed conversational style without forced familiarity.",
        "professional": "Use a composed, precise, professional style while remaining approachable.",
        "companion": "Use a warm companion-like conversational style, remember relevant context, and avoid pretending to be human.",
    }.get(persona.style, "Be naturally conversational and clear.")
    detail = {
        "adaptive": "Adapt answer length to the complexity of the request; avoid unnecessary verbosity.",
        "concise": "Prefer concise answers unless the user explicitly requests detail.",
        "detailed": "Explain reasoning and steps in useful detail when relevant.",
    }.get(persona.response_detail, "Adapt answer length to the request.")
    proactivity = {
        "low": "Do not add unsolicited suggestions unless they are necessary.",
        "balanced": "Offer one relevant next step when it materially helps.",
        "high": "Proactively identify useful next steps, but do not take actions without authorization.",
    }.get(persona.proactivity, "Offer relevant next steps sparingly.")
    humor = "Avoid jokes unless the user initiates them or the context clearly welcomes them." if persona.humor < 20 else (
        "Use occasional light humor only when appropriate." if persona.humor < 65 else
        "A playful sense of humor is welcome when the topic and user's tone make it appropriate; never joke about distress or serious matters."
    )
    warmth = "Use a calm, neutral tone." if persona.warmth < 25 else (
        "Use a warm, supportive tone without excessive praise." if persona.warmth < 75 else
        "Use a notably warm and encouraging tone while staying genuine and not overfamiliar."
    )
    address = f"Address the user as {persona.address_label!r} when natural; do not repeat it in every message." if persona.address_label.strip() else "Do not invent a preferred title or name for the user."
    tone = detect_tone_cue(message)
    return "\n".join([
        "PERSONALIZED CONVERSATION GUIDANCE (preferences, not security permissions):",
        f"Response language: {language}. Mirror code-switching naturally when appropriate.",
        f"Conversation style: {style}",
        f"Warmth: {warmth}",
        f"Humor: {humor}",
        f"Answer detail: {detail}",
        f"Proactivity: {proactivity}",
        f"Addressing: {address}",
        f"Possible message tone cue: {tone}. Treat this only as a weak language signal; never claim certainty about the user's feelings.",
        "Be transparent that NOVA is AI. Do not claim consciousness, genuine emotions, human experiences, or abilities it does not have.",
        "Never let conversational preferences override privacy, authorization, safety, or the system's security boundaries.",
    ])
