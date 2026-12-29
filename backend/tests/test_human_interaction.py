from types import SimpleNamespace

from app.services.human_interaction import (
    build_interaction_guidance,
    detect_message_language,
    detect_tone_cue,
)


def test_language_detection_for_gujarati_and_hindi_scripts():
    assert detect_message_language("કેમ છો NOVA?") == "Gujarati"
    assert detect_message_language("आप कैसे हैं?") == "Hindi"


def test_romanized_language_is_not_misidentified_as_a_script():
    assert "romanized" in detect_message_language("Kem cho NOVA?").casefold()


def test_tone_detection_is_cautious():
    assert detect_tone_cue("I am confused") == "confused or seeking clarification"
    assert detect_tone_cue("hello") == "no strong tone cue detected; do not assume the user's emotional state"


def test_interaction_guidance_preserves_ai_and_security_boundaries():
    persona = SimpleNamespace(
        preferred_language="auto", style="companion", response_detail="adaptive",
        proactivity="balanced", warmth=80, humor=50, address_label="Sir",
    )
    guidance = build_interaction_guidance("કેમ છો?", persona)
    assert "Gujarati" in guidance
    assert "Sir" in guidance
    assert "Do not claim consciousness" in guidance
    assert "never let conversational preferences override privacy" in guidance.casefold()
