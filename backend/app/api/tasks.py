from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.session import get_db
from app.models.task import Task
from app.models.user import User
from app.schemas.task import TaskCreate, TaskResponse, TaskUpdate


router = APIRouter(
    prefix="/tasks",
    tags=["tasks"],
)


@router.get("", response_model=list[TaskResponse])
def list_tasks(
    task_status: str | None = Query(
        default=None,
        alias="status",
        pattern="^(pending|completed)$",
    ),
    priority: str | None = Query(
        default=None,
        pattern="^(High|Medium|Low)$",
    ),
    sort_by: str = Query(
        default="created_at",
        pattern="^(created_at|due_at|priority|title)$",
    ),
    sort_order: str = Query(
        default="desc",
        pattern="^(asc|desc)$",
    ),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    statement = select(Task).where(
        Task.user_id == user.id,
    )

    if task_status:
        statement = statement.where(
            Task.status == task_status,
        )

    if priority:
        statement = statement.where(
            Task.priority == priority,
        )

    sort_column = getattr(Task, sort_by)

    if sort_order == "asc":
        statement = statement.order_by(sort_column.asc())
    else:
        statement = statement.order_by(sort_column.desc())

    return list(
        db.scalars(statement).all(),
    )


@router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_task(
    data: TaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    task = Task(
        user_id=user.id,
        title=data.title.strip(),
        description=data.description.strip()
        if data.description
        else None,
        due_at=data.due_at,
        priority=data.priority,
        status="pending",
    )

    db.add(task)
    db.commit()
    db.refresh(task)

    return task


@router.get(
    "/{task_id}",
    response_model=TaskResponse,
)
def get_task(
    task_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    task = db.scalar(
        select(Task).where(
            Task.id == task_id,
            Task.user_id == user.id,
        )
    )

    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )

    return task


@router.patch(
    "/{task_id}",
    response_model=TaskResponse,
)
def update_task(
    task_id: str,
    data: TaskUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    task = db.scalar(
        select(Task).where(
            Task.id == task_id,
            Task.user_id == user.id,
        )
    )

    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )

    update_data = data.model_dump(
        exclude_unset=True,
    )

    if "title" in update_data:
        task.title = update_data["title"].strip()

    if "description" in update_data:
        description = update_data["description"]
        task.description = (
            description.strip()
            if description
            else None
        )

    if "due_at" in update_data:
        task.due_at = update_data["due_at"]

    if "priority" in update_data:
        task.priority = update_data["priority"]

    if "status" in update_data:
        new_status = update_data["status"]
        task.status = new_status

        if new_status == "completed":
            task.completed_at = datetime.now(timezone.utc)
        else:
            task.completed_at = None

    db.commit()
    db.refresh(task)

    return task


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_task(
    task_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    task = db.scalar(
        select(Task).where(
            Task.id == task_id,
            Task.user_id == user.id,
        )
    )

    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )

    db.delete(task)
    db.commit()

    return None