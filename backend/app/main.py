from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.api.nova import router as nova_router
from app.api.live_voice import router as live_voice_router
from app.api.tasks import router as tasks_router
from app.core.config import get_settings
from app.db.session import Base, engine
from app.models import (
    AuditEvent,
    ChatMessage,
    Conversation,
    ConversationPersona,
    Device,
    PendingRegistration,
    PersonalMemory,
    Resource,
    ResourcePermission,
    Role,
    Task,
    User,
    UserProfile,
    UserRole,
    UserSession,
    VerificationCode,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Development bootstrap. Use Alembic migrations for production schema changes.
    Base.metadata.create_all(bind=engine)
    # Safe additive migration for installations created before multi-chat support.
    columns = {column["name"] for column in inspect(engine).get_columns("chat_messages")}
    if "conversation_id" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE chat_messages ADD COLUMN conversation_id VARCHAR(36)"))
            connection.execute(text("CREATE INDEX IF NOT EXISTS ix_chat_messages_conversation_id ON chat_messages (conversation_id)"))
    # Keep pre-existing messages: group them into a clearly named legacy conversation per user.
    with engine.begin() as connection:
        legacy_users = connection.execute(text("SELECT DISTINCT user_id FROM chat_messages WHERE conversation_id IS NULL")).scalars().all()
        for user_id in legacy_users:
            conversation_id = connection.execute(
                text("SELECT id FROM nova_conversations WHERE user_id = :user_id ORDER BY created_at ASC LIMIT 1"),
                {"user_id": user_id},
            ).scalar_one_or_none()
            if conversation_id is None:
                import uuid
                conversation_id = str(uuid.uuid4())
                connection.execute(
                    text("INSERT INTO nova_conversations (id, user_id, title) VALUES (:id, :user_id, :title)"),
                    {"id": conversation_id, "user_id": user_id, "title": "Previous chat"},
                )
            connection.execute(
                text("UPDATE chat_messages SET conversation_id = :conversation_id WHERE user_id = :user_id AND conversation_id IS NULL"),
                {"conversation_id": conversation_id, "user_id": user_id},
            )
    yield


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.5.0",
    description="NOVA — Your Personal AI System",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (health_router, auth_router, tasks_router, nova_router, live_voice_router):
    app.include_router(router, prefix=settings.api_prefix)


@app.get("/")
def root():
    return {"system": "NOVA", "service": "backend", "status": "online"}
