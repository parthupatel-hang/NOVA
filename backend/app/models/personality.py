from datetime import datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ConversationPersona(Base):
    __tablename__ = "nova_conversation_personas"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"),
        unique=True, index=True, nullable=False,
    )
    style: Mapped[str] = mapped_column(String(24), default="balanced", nullable=False)
    warmth: Mapped[int] = mapped_column(Integer, default=70, nullable=False)
    humor: Mapped[int] = mapped_column(Integer, default=35, nullable=False)
    response_detail: Mapped[str] = mapped_column(String(16), default="adaptive", nullable=False)
    proactivity: Mapped[str] = mapped_column(String(16), default="balanced", nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(12), default="auto", nullable=False)
    address_label: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
