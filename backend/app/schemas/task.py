from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    due_at: datetime | None = None
    priority: str = Field(default="Medium", pattern="^(High|Medium|Low)$")


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    due_at: datetime | None = None
    priority: str | None = Field(
        default=None,
        pattern="^(High|Medium|Low)$",
    )
    status: str | None = Field(
        default=None,
        pattern="^(pending|completed)$",
    )


class TaskResponse(BaseModel):
    id: str
    user_id: str
    title: str
    description: str | None
    due_at: datetime | None
    priority: str
    status: str
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)