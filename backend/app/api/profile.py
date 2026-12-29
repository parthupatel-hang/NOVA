from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.session import get_db
from app.models.profile import UserProfile
from app.models.user import User
from app.schemas.profile import ProfileResponse, ProfileUpdate


router = APIRouter(prefix="/profile", tags=["profile"])


def get_or_create_profile(db: Session, user: User) -> UserProfile:
    profile = db.scalar(
        select(UserProfile).where(UserProfile.user_id == user.id)
    )

    if profile:
        return profile

    profile = UserProfile(
        user_id=user.id,
        display_name=user.full_name,
        language="en",
        timezone="Asia/Kolkata",
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("", response_model=ProfileResponse)
def get_profile(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return get_or_create_profile(db, user)


@router.patch("", response_model=ProfileResponse)
def update_profile(
    data: ProfileUpdate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    profile = get_or_create_profile(db, user)

    updates = data.model_dump(exclude_unset=True)

    for field, value in updates.items():
        setattr(profile, field, value)

    db.add(profile)
    db.commit()
    db.refresh(profile)

    return profile
