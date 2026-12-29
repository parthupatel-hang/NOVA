import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token,
    new_refresh_token,
    verify_password,
)
from app.models.registration import PendingRegistration
from app.models.session import UserSession
from app.models.user import User
from app.schemas.auth import (
    CompleteRegistrationRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
from app.services.verification import issue_code, verify_code


class AuthService:
    @staticmethod
    def register(db: Session, data: RegisterRequest):
        email = str(data.email).lower() if data.email else None
        phone = data.phone.strip() if data.phone else None
        username = data.username.strip().lower()

        if email and db.scalar(select(User).where(User.email == email)):
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        if phone and db.scalar(select(User).where(User.phone == phone)):
            raise HTTPException(status_code=409, detail="An account with this phone already exists.")
        if db.scalar(select(User).where(User.username == username)):
            raise HTTPException(status_code=409, detail="That username is already in use.")

        now = datetime.now(timezone.utc)
        # Password is deliberately not collected at the OTP stage. Keep the
        # existing NOT NULL database column satisfied with a random temporary
        # hash; it is replaced with the real password at completion.
        temporary_password = data.password or secrets.token_urlsafe(32)
        pending = PendingRegistration(
            email=email,
            phone=phone,
            password_hash=hash_password(temporary_password),
            full_name=data.full_name.strip(),
            username=username,
            verified=False,
            expires_at=now + timedelta(minutes=15),
        )
        db.add(pending)
        db.commit()
        target = email or phone
        code = issue_code(db, pending.id, "registration")
        settings = get_settings()
        if settings.dev_show_otp:
            print(f"[NOVA DEV OTP] registration={pending.id} target={target} code={code}")
        return pending.id, target, code if settings.dev_show_otp else None

    @staticmethod
    def verify_registration(db: Session, registration_id: str, code: str):
        pending = db.get(PendingRegistration, registration_id)
        now = datetime.now(timezone.utc)
        if not pending or pending.expires_at < now:
            raise HTTPException(status_code=400, detail="Registration is invalid or expired.")
        if not verify_code(db, registration_id, "registration", code):
            raise HTTPException(status_code=400, detail="Verification code is incorrect or expired.")

        pending.verified = True
        db.commit()
        return {"verified": True, "registration_id": pending.id}

    @staticmethod
    def complete_registration(db: Session, data: CompleteRegistrationRequest):
        pending = db.get(PendingRegistration, data.registration_id)
        now = datetime.now(timezone.utc)
        if not pending or pending.expires_at < now:
            raise HTTPException(status_code=400, detail="Registration is invalid or expired.")
        if not pending.verified:
            raise HTTPException(status_code=403, detail="Contact verification is required before account creation.")

        if pending.email and db.scalar(select(User).where(User.email == pending.email)):
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        if pending.phone and db.scalar(select(User).where(User.phone == pending.phone)):
            raise HTTPException(status_code=409, detail="An account with this phone already exists.")
        if db.scalar(select(User).where(User.username == pending.username)):
            raise HTTPException(status_code=409, detail="That username is already in use.")

        user = User(
            email=pending.email or f"{pending.username}@phone.nova",
            phone=pending.phone,
            password_hash=hash_password(data.password),
            full_name=pending.full_name,
            username=pending.username,
            is_verified=True,
        )
        db.add(user)
        db.delete(pending)
        db.commit()
        db.refresh(user)

        access, expires_in = create_access_token(user.id)
        refresh = AuthService._create_session(db, user.id, None)
        return TokenResponse(
            user=UserResponse.model_validate(user),
            access_token=access,
            refresh_token=refresh,
            token_type="bearer",
            expires_in=expires_in,
        )

    @staticmethod
    def _create_session(db: Session, user_id: str, device_id: str | None) -> str:
        refresh = new_refresh_token()
        settings = get_settings()
        db.add(UserSession(
            user_id=user_id,
            refresh_token_hash=hash_token(refresh),
            device_id=device_id,
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days),
        ))
        db.commit()
        return refresh

    @staticmethod
    def login(db: Session, data: LoginRequest) -> TokenResponse:
        user = db.scalar(select(User).where(User.email == str(data.email).lower()))
        if not user or not verify_password(data.password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")
        if not user.is_verified:
            raise HTTPException(status_code=403, detail="Account contact verification is required.")
        access, expires_in = create_access_token(user.id)
        refresh = AuthService._create_session(db, user.id, data.device_id)
        return TokenResponse(access_token=access, refresh_token=refresh, expires_in=expires_in, user=UserResponse.model_validate(user))

    @staticmethod
    def refresh(db: Session, refresh_token: str):
        row = db.scalar(select(UserSession).where(UserSession.refresh_token_hash == hash_token(refresh_token)))
        now = datetime.now(timezone.utc)
        if not row or row.revoked_at or row.expires_at < now:
            raise HTTPException(status_code=401, detail="Refresh token is invalid or expired.")
        user = db.get(User, row.user_id)
        if not user or not user.is_active:
            raise HTTPException(status_code=401, detail="User session is no longer valid.")
        row.revoked_at = now
        access, expires_in = create_access_token(user.id)
        new_refresh = AuthService._create_session(db, user.id, row.device_id)
        return TokenResponse(access_token=access, refresh_token=new_refresh, expires_in=expires_in, user=UserResponse.model_validate(user))

    @staticmethod
    def verify_current_password(db: Session, refresh_token: str, password: str):
        row = db.scalar(
            select(UserSession).where(
                UserSession.refresh_token_hash == hash_token(refresh_token)
            )
        )
        now = datetime.now(timezone.utc)
        if not row or row.revoked_at or row.expires_at < now:
            raise HTTPException(status_code=401, detail="Your session is invalid or expired.")

        user = db.get(User, row.user_id)
        if not user or not user.is_active:
            raise HTTPException(status_code=401, detail="User session is no longer valid.")

        if not verify_password(password, user.password_hash):
            raise HTTPException(status_code=401, detail="Password is incorrect.")

        return True

    @staticmethod
    def logout(db: Session, refresh_token: str):
        row = db.scalar(
            select(UserSession).where(
                UserSession.refresh_token_hash == hash_token(refresh_token)
            )
        )
        if row and not row.revoked_at:
            row.revoked_at = datetime.now(timezone.utc)
            db.commit()
