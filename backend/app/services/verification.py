from datetime import datetime, timedelta, timezone
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import hash_token, new_verification_code
from app.models.verification import VerificationCode


def issue_code(db: Session, target: str, purpose: str) -> str:
    now = datetime.now(timezone.utc)
    db.execute(update(VerificationCode).where(VerificationCode.target == target, VerificationCode.purpose == purpose, VerificationCode.consumed_at.is_(None)).values(consumed_at=now))
    code = new_verification_code()
    row = VerificationCode(target=target, purpose=purpose, code_hash=hash_token(code), expires_at=now + timedelta(minutes=10))
    db.add(row)
    db.commit()
    return code


def verify_code(db: Session, target: str, purpose: str, code: str) -> bool:
    now = datetime.now(timezone.utc)
    row = db.scalar(select(VerificationCode).where(VerificationCode.target == target, VerificationCode.purpose == purpose, VerificationCode.consumed_at.is_(None)).order_by(VerificationCode.created_at.desc()))
    if not row or row.expires_at < now or row.attempts >= 5:
        return False
    row.attempts += 1
    if row.code_hash != hash_token(code):
        db.commit()
        return False
    row.consumed_at = now
    db.commit()
    return True
