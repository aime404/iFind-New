"""Authentication REST endpoints (/api/v1/auth/*)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from app.core.dependencies import get_uow
from app.database.session import UnitOfWork
from app.modules.auth.schemas import AuthTokenResponse, LoginRequest, LogoutRequest, RefreshRequest, RegisterRequest
from app.modules.auth.service import AuthService

auth_router = APIRouter(prefix="/auth", tags=["Authentication"])


def _client_meta(request: Request) -> tuple[str | None, str | None]:
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent")
    return ip, ua


@auth_router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> AuthTokenResponse:
    ip, ua = _client_meta(request)
    res = AuthService.register(uow.session, payload, ip_address=ip, user_agent=ua)
    uow.commit()
    return res


@auth_router.post("/login", response_model=AuthTokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> AuthTokenResponse:
    ip, ua = _client_meta(request)
    res = AuthService.login(uow.session, payload, ip_address=ip, user_agent=ua)
    uow.commit()
    return res


@auth_router.post("/refresh", response_model=AuthTokenResponse)
def refresh_session(
    payload: RefreshRequest,
    request: Request,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> AuthTokenResponse:
    ip, ua = _client_meta(request)
    res = AuthService.refresh(uow.session, payload.refresh_token, ip_address=ip, user_agent=ua)
    uow.commit()
    return res


@auth_router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    payload: LogoutRequest,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> None:
    AuthService.logout(uow.session, payload.refresh_token)
    uow.commit()
