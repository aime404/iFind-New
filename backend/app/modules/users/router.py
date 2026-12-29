"""User profile REST endpoints (/api/v1/users/me)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.dependencies import get_current_user, get_db_session, get_uow
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.users.schemas import DeactivateAccountRequest, UpdateProfileRequest, UserProfileOut
from app.modules.users.service import UserService

users_router = APIRouter(prefix="/users", tags=["Users"])


@users_router.get("/me", response_model=UserProfileOut)
def get_my_profile(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[object, Depends(get_db_session)],
) -> UserProfileOut:
    return UserService.get_profile(db, current_user)  # type: ignore[arg-type]


@users_router.patch("/me", response_model=UserProfileOut)
def update_my_profile(
    payload: UpdateProfileRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> UserProfileOut:
    res = UserService.update_profile(uow.session, current_user, payload)
    uow.commit()
    return res


@users_router.post("/me/deactivate", response_model=UserProfileOut)
def request_account_deactivation(
    payload: DeactivateAccountRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> UserProfileOut:
    res = UserService.request_deactivation(uow.session, current_user, payload)
    uow.commit()
    return res


@users_router.post("/me/deactivate/cancel", response_model=UserProfileOut)
def cancel_account_deactivation(
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> UserProfileOut:
    res = UserService.cancel_deactivation(uow.session, current_user)
    uow.commit()
    return res
