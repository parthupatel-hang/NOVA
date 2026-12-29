from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PersonalityUpdate(BaseModel):
    style: str | None = Field(default=None, pattern=r"^(balanced|friendly|professional|companion)$")
    warmth: int | None = Field(default=None, ge=0, le=100)
    humor: int | None = Field(default=None, ge=0, le=100)
    response_detail: str | None = Field(default=None, pattern=r"^(adaptive|concise|detailed)$")
    proactivity: str | None = Field(default=None, pattern=r"^(low|balanced|high)$")
    address_label: str | None = Field(default=None, max_length=40)

    @field_validator("address_label")
    @classmethod
    def validate_address_label(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if any(not (char.isalnum() or char in " ._-") for char in value):
            raise ValueError("Use letters, numbers, spaces, dots, underscores, or hyphens only.")
        return value


class PersonalityResponse(BaseModel):
    style: str
    warmth: int
    humor: int
    response_detail: str
    proactivity: str
    address_label: str
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
