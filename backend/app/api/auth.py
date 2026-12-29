from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    CompleteRegistrationRequest,
    ContactVerificationResponse,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    RegisterResponse,
    TokenResponse,
    UserResponse,
    VerifyPasswordRequest,
    VerifyRegistrationRequest,
)
from app.services.auth import AuthService


router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post("/register/request", response_model=RegisterResponse, status_code=202)
def register_request(data: RegisterRequest, db: Session = Depends(get_db)):
    registration_id, target, dev_otp = AuthService.register(db, data)
    return RegisterResponse(registration_id=registration_id, delivery_target=target, dev_otp=dev_otp)


@router.post("/register/verify", response_model=ContactVerificationResponse)
def register_verify(data: VerifyRegistrationRequest, db: Session = Depends(get_db)):
    return AuthService.verify_registration(db, data.registration_id, data.code)


@router.post("/register/complete", response_model=TokenResponse)
def register_complete(data: CompleteRegistrationRequest, db: Session = Depends(get_db)):
    return AuthService.complete_registration(db, data)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    return AuthService.login(db, data)


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(current_user)):
    return UserResponse.model_validate(user)


@router.post("/refresh", response_model=TokenResponse)
def refresh(data: RefreshRequest, db: Session = Depends(get_db)):
    return AuthService.refresh(db, data.refresh_token)


@router.post("/verify-password")
def verify_password(data: VerifyPasswordRequest, db: Session = Depends(get_db)):
    AuthService.verify_current_password(db, data.refresh_token, data.password)
    return {"verified": True}


@router.post("/logout")
def logout(data: LogoutRequest, db: Session = Depends(get_db)):
    AuthService.logout(db, data.refresh_token)
    return {"status": "signed_out"}
