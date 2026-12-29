from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class ChatRequest(BaseModel):
    conversation_id: str | None = Field(default=None, max_length=36)
    message: str = Field(min_length=1, max_length=8000)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Message cannot be empty.")
        return value


class ChatResponse(BaseModel):
    conversation_id: str
    reply: str
    model: str
    created_at: datetime


class ChatHistoryItem(BaseModel):
    id: str
    role: str
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class MemoryCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    category: str = Field(default="general", min_length=1, max_length=40)

    @field_validator("content", "category")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be empty.")
        return value


class MemoryResponse(BaseModel):
    id: str
    content: str
    category: str
    source: str
    created_at: datetime

    model_config = {"from_attributes": True}


class VoiceSpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)

    @field_validator("text")
    @classmethod
    def validate_voice_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Voice text cannot be empty.")
        return value


class ConversationCreate(BaseModel):
    title: str = Field(default="New chat", min_length=1, max_length=160)

class ConversationRename(BaseModel):
    title: str = Field(min_length=1, max_length=160)

class ConversationResponse(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}
