from datetime import datetime, timezone
from zoneinfo import ZoneInfo
import base64

import httpx

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.nova_data import AuditEvent, ChatMessage, Conversation, PersonalMemory
from app.models.personality import ConversationPersona
from app.models.user import User
from app.schemas.nova import ChatHistoryItem, ChatRequest, ChatResponse, ConversationCreate, ConversationRename, ConversationResponse, MemoryCreate, MemoryResponse, VoiceSpeakRequest
from app.schemas.personality import PersonalityResponse, PersonalityUpdate
from app.services.human_interaction import build_interaction_guidance, detect_tts_language
from app.services.gemini import generate_reply
from app.services.desktop_control import (
    capture_screen_context,
    detect_quick_open_app,
    detect_quick_open_url,
    detect_quick_search,
    execute_desktop_tool,
    open_installed_app,
    open_website,
    search_web,
    agent_request,
    is_screen_question,
)

router = APIRouter(prefix="/nova", tags=["NOVA Core"])


def get_or_create_persona(db: Session, user: User) -> ConversationPersona:
    persona = db.scalar(
        select(ConversationPersona).where(ConversationPersona.user_id == user.id)
    )
    if persona:
        return persona
    persona = ConversationPersona(user_id=user.id)
    db.add(persona)
    db.commit()
    db.refresh(persona)
    return persona


@router.get("/personality", response_model=PersonalityResponse)
def get_personality(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return get_or_create_persona(db, user)


@router.patch("/personality", response_model=PersonalityResponse)
def update_personality(
    data: PersonalityUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    persona = get_or_create_persona(db, user)
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(persona, field, value.strip() if isinstance(value, str) else value)
    db.add(persona)
    db.add(AuditEvent(user_id=user.id, event_type="nova.personality.updated", outcome="success"))
    db.commit()
    db.refresh(persona)
    return persona


@router.get("/status")
def nova_status(user: User = Depends(current_user)):
    settings = get_settings()
    return {
        "system": "NOVA",
        "core": "online",
        "ai_provider": "gemini",
        "ai_configured": bool(settings.gemini_api_key),
        "model": settings.gemini_model,
        "authenticated_user": user.username,
    }


@router.get("/desktop/apps")
async def desktop_apps(user: User = Depends(current_user)):
    return await agent_request("GET", "/apps", user_id=user.id)


@router.get("/desktop/health")
async def desktop_health(user: User = Depends(current_user)):
    return await agent_request("GET", "/health")


@router.post("/voice/transcribe")
async def transcribe_voice(audio: UploadFile = File(...), user: User = Depends(current_user)):
    """Transcribe one user-initiated WAV speech segment with Gemini's multilingual audio understanding."""
    if audio.content_type not in {"audio/wav", "audio/x-wav", "audio/wave", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="NOVA voice input must be uploaded as WAV audio.")
    audio_bytes = await audio.read(8 * 1024 * 1024 + 1)
    if not audio_bytes:
        raise HTTPException(status_code=422, detail="No voice audio was captured.")
    if len(audio_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Voice segment is too large. Please speak in shorter turns.")

    settings = get_settings()
    if not settings.gemini_api_key:
        raise HTTPException(status_code=503, detail="Gemini is not configured for multilingual voice transcription.")
    model = settings.gemini_model.strip() or "gemini-2.5-flash"
    payload = {
        "contents": [{"role": "user", "parts": [
            {"text": "Transcribe the spoken audio exactly in the language or languages spoken. Detect Gujarati, Hindi, English, or natural code-switching automatically. Preserve the speaker's original words and meaning. Do not translate, summarize, explain, or add labels. Return only the transcription."},
            {"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(audio_bytes).decode("ascii")}},
        ]}],
        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 768},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=15.0)) as client:
            response = await client.post(url, params={"key": settings.gemini_api_key}, json=payload)
        if response.status_code in {401, 403}:
            raise HTTPException(status_code=502, detail="Gemini rejected the configured API key for voice transcription.")
        if response.status_code == 429:
            raise HTTPException(status_code=503, detail="Gemini voice transcription quota or rate limit reached.")
        if response.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Gemini voice transcription returned HTTP {response.status_code}.")
        data = response.json()
        candidates = data.get("candidates") or []
        parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
        transcript = "\n".join(part.get("text", "") for part in parts if part.get("text")).strip()
        if not transcript:
            raise HTTPException(status_code=422, detail="NOVA could not recognize the spoken words. Please try again.")
        return {"transcript": transcript}
    except HTTPException:
        raise
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Voice transcription timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not reach Gemini for voice transcription. Check internet access.") from exc


@router.post("/voice/speak")
async def speak_text(data: VoiceSpeakRequest, user: User = Depends(current_user)):
    """Generate speech using Microsoft's free Edge neural TTS voices."""
    try:
        import edge_tts
        language = detect_tts_language(data.text)
        voice = {
            "en": "en-IN-PrabhatNeural",
            "hi": "hi-IN-MadhurNeural",
            "gu": "gu-IN-NiranjanNeural",
        }[language]
        communicator = edge_tts.Communicate(data.text, voice)
        audio_chunks = []
        async for chunk in communicator.stream():
            if chunk.get("type") == "audio":
                audio_chunks.append(chunk["data"])
        audio_data = b"".join(audio_chunks)
        if not audio_data:
            raise RuntimeError("The speech service returned no audio.")
        return Response(
            content=audio_data,
            media_type="audio/mpeg",
            headers={"Cache-Control": "no-store", "X-NOVA-Voice": voice},
        )
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Male neural voice is not installed. Run backend/SETUP_BACKEND.bat to install requirements.") from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="NOVA could not reach the free online voice service. Check internet access and try again.") from exc


@router.get("/conversations", response_model=list[ConversationResponse])
def list_conversations(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = list(db.scalars(select(Conversation).where(Conversation.user_id == user.id).order_by(Conversation.updated_at.desc())).all())
    return rows


def build_welcome_message(user: User) -> str:
    now = datetime.now(ZoneInfo("Asia/Kolkata"))
    name = (getattr(user, "full_name", None) or getattr(user, "username", None) or "there").strip()
    return f"Welcome back, {name}! I’m NOVA. How can I help you today?"


@router.post("/conversations", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
def create_conversation(data: ConversationCreate, welcome: bool = Query(default=False), db: Session = Depends(get_db), user: User = Depends(current_user)):
    title = data.title.strip() or "New chat"
    row = Conversation(user_id=user.id, title=title)
    db.add(row)
    db.flush()
    if welcome:
        db.add(ChatMessage(user_id=user.id, conversation_id=row.id, role="model", content=build_welcome_message(user)))
    db.add(AuditEvent(user_id=user.id, event_type="nova.chat.created", outcome="success"))
    db.commit()
    db.refresh(row)
    return row


@router.patch("/conversations/{conversation_id}", response_model=ConversationResponse)
def rename_conversation(conversation_id: str, data: ConversationRename, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.scalar(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))
    if not row:
        raise HTTPException(status_code=404, detail="Chat not found.")
    row.title = data.title.strip()
    db.commit()
    db.refresh(row)
    return row


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(conversation_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    row = db.scalar(select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id))
    if not row:
        raise HTTPException(status_code=404, detail="Chat not found.")
    messages = list(db.scalars(select(ChatMessage).where(ChatMessage.conversation_id == row.id, ChatMessage.user_id == user.id)).all())
    for message in messages:
        db.delete(message)
    db.delete(row)
    db.add(AuditEvent(user_id=user.id, event_type="nova.chat.deleted", outcome="success"))
    db.commit()
    return None


@router.post("/chat", response_model=ChatResponse)
async def chat(data: ChatRequest, db: Session = Depends(get_db), user: User = Depends(current_user)):
    message = data.message.strip()
    if not message:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")

    conversation = None
    if data.conversation_id:
        conversation = db.scalar(select(Conversation).where(Conversation.id == data.conversation_id, Conversation.user_id == user.id))
        if not conversation:
            raise HTTPException(status_code=404, detail="Chat not found or access denied.")
    else:
        # Never silently attach a request without an ID to the previous chat.
        # The frontend normally supplies an ID; this is a safe fresh-chat fallback.
        conversation = Conversation(user_id=user.id, title=message[:56] or "New chat")
        db.add(conversation)
        db.flush()

    history_rows = list(db.scalars(
        select(ChatMessage).where(ChatMessage.user_id == user.id, ChatMessage.conversation_id == conversation.id)
        .order_by(ChatMessage.created_at.desc()).limit(get_settings().nova_max_history_messages)
    ).all())
    history_rows.reverse()
    history = [{"role": row.role, "content": row.content} for row in history_rows]

    memory_rows = list(db.scalars(
        select(PersonalMemory).where(PersonalMemory.user_id == user.id)
        .order_by(PersonalMemory.created_at.desc()).limit(12)
    ).all())
    memories = [row.content for row in memory_rows]

    persona = get_or_create_persona(db, user)
    interaction_guidance = build_interaction_guidance(message, persona)
    settings = get_settings()
    tool_executor = (lambda name, args: execute_desktop_tool(name, args, user_id=user.id)) if settings.desktop_agent_token.strip() else None
    image_context = None
    if is_screen_question(message):
        try:
            screen_payload = await capture_screen_context(user_id=user.id)
            image_context = {
                "mime_type": screen_payload.get("mime_type", "image/png"),
                "data": screen_payload.get("image_base64", ""),
            }
        except HTTPException as exc:
            reply = f"I could not capture your screen: {exc.detail}"
            model = "desktop-agent"
        else:
            reply, model = await generate_reply(
                message, history, memories, interaction_guidance,
                tool_executor=tool_executor, image=image_context,
            )
    else:
        quick_app = detect_quick_open_app(message)
        quick_url = detect_quick_open_url(message)
        quick_query = detect_quick_search(message)
        try:
            if quick_app:
                result = await open_installed_app(quick_app, user_id=user.id)
                app_name = result.get("app", quick_app)
                reply = f"Started {app_name}. Windows accepted the application launch request."
                model = "desktop-agent"
            elif quick_url:
                result = await open_website(quick_url, user_id=user.id)
                if result.get("automation") is False:
                    reply = f"Opened {result.get('url', quick_url)} in the default browser. NOVA page-reading and tab automation are not installed yet."
                else:
                    reply = f"Opened {result.get('url', quick_url)} in the NOVA browser profile."
                model = "desktop-agent"
            elif quick_query:
                result = await search_web(quick_query, user_id=user.id)
                if result.get("automation") is False:
                    reply = f"Opened a browser search for: {quick_query}. Page-reading automation is not installed yet."
                else:
                    reply = f"Opened a NOVA browser search for: {quick_query}"
                model = "desktop-agent"
            else:
                reply, model = await generate_reply(
                    message, history, memories, interaction_guidance,
                    tool_executor=tool_executor,
                )
        except HTTPException as exc:
            detail = exc.detail
            if isinstance(detail, dict):
                message_text = detail.get("message", "The requested desktop action could not be completed.")
                suggestions = detail.get("suggestions") or []
                if suggestions:
                    message_text += " Installed app matches: " + ", ".join(str(x) for x in suggestions)
                reply = message_text
            else:
                reply = str(detail)
            model = "desktop-agent"
    now = datetime.now(timezone.utc)
    if not history_rows and conversation.title == "New chat":
        conversation.title = message[:56] + ("…" if len(message) > 56 else "")
    db.add(ChatMessage(user_id=user.id, conversation_id=conversation.id, role="user", content=message))
    db.add(ChatMessage(user_id=user.id, conversation_id=conversation.id, role="model", content=reply))
    conversation.updated_at = now
    db.add(AuditEvent(user_id=user.id, event_type="nova.chat.completed", outcome="success", details=f"model={model}"))
    db.commit()
    return ChatResponse(conversation_id=conversation.id, reply=reply, model=model, created_at=now)


@router.get("/chat/history", response_model=list[ChatHistoryItem])
def chat_history(
    conversation_id: str | None = Query(default=None, max_length=36),
    limit: int = Query(default=40, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    query = select(ChatMessage).where(ChatMessage.user_id == user.id)
    if conversation_id:
        owned = db.scalar(select(Conversation.id).where(Conversation.id == conversation_id, Conversation.user_id == user.id))
        if not owned:
            raise HTTPException(status_code=404, detail="Chat not found or access denied.")
        query = query.where(ChatMessage.conversation_id == conversation_id)
    rows = list(db.scalars(query.order_by(ChatMessage.created_at.desc()).limit(limit)).all())
    rows.reverse()
    return rows


@router.delete("/chat/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_chat_history(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = list(db.scalars(select(ChatMessage).where(ChatMessage.user_id == user.id)).all())
    for row in rows:
        db.delete(row)
    conversations = list(db.scalars(select(Conversation).where(Conversation.user_id == user.id)).all())
    for conversation in conversations:
        db.delete(conversation)
    db.add(AuditEvent(user_id=user.id, event_type="nova.chat.history_cleared", outcome="success"))
    db.commit()
    return None


@router.get("/memories", response_model=list[MemoryResponse])
def list_memories(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return list(db.scalars(
        select(PersonalMemory).where(PersonalMemory.user_id == user.id)
        .order_by(PersonalMemory.created_at.desc()).limit(100)
    ).all())


@router.post("/memories", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
def create_memory(data: MemoryCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    memory = PersonalMemory(user_id=user.id, content=data.content.strip(), category=data.category.strip().lower(), source="user")
    db.add(memory)
    db.add(AuditEvent(user_id=user.id, event_type="nova.memory.created", outcome="success", details=f"category={memory.category}"))
    db.commit()
    db.refresh(memory)
    return memory


@router.delete("/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(memory_id: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    memory = db.scalar(select(PersonalMemory).where(PersonalMemory.id == memory_id, PersonalMemory.user_id == user.id))
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found.")
    db.delete(memory)
    db.add(AuditEvent(user_id=user.id, event_type="nova.memory.deleted", outcome="success"))
    db.commit()
    return None
