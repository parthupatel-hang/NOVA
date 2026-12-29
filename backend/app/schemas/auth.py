from pydantic import BaseModel, EmailStr, Field, model_validator


class RegisterRequest(BaseModel):
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=32)
    password: str | None = Field(default=None, min_length=5, max_length=128)
    full_name: str = Field(min_length=1, max_length=120)
    username: str = Field(min_length=3, max_length=48, pattern=r"^[A-Za-z0-9_]+$")

    @model_validator(mode="after")
    def validate_contact(self):
        if not self.email and not self.phone:
            raise ValueError("Email or phone is required.")
        return self


class RegisterResponse(BaseModel):
    registration_id: str
    verification_required: bool = True
    delivery_target: str
    dev_otp: str | None = None


class VerifyRegistrationRequest(BaseModel):
    registration_id: str
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ContactVerificationResponse(BaseModel):
    verified: bool
    registration_id: str


class CompleteRegistrationRequest(BaseModel):
    registration_id: str
    password: str = Field(min_length=5, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember_device: bool = True
    device_id: str | None = Field(default=None, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: "UserResponse"


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    phone: str | None
    full_name: str
    username: str
    verified: bool = Field(validation_alias="is_verified")

    model_config = {"from_attributes": True}


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str


class VerifyPasswordRequest(BaseModel):
    refresh_token: str
    password: str = Field(min_length=1, max_length=128)
