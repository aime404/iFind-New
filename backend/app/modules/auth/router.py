"""Authentication REST endpoints (/api/v1/auth/*)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from app.core.dependencies import get_optional_current_user, get_uow
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.auth.schemas import (
    AuthTokenResponse,
    EmailVerificationResult,
    LoginRequest,
    LogoutRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    VerifyEmailRequest,
)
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


@auth_router.post("/verify-email", response_model=EmailVerificationResult)
def verify_email(
    payload: VerifyEmailRequest,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> EmailVerificationResult:
    res = AuthService.verify_email(uow.session, payload.token)
    uow.commit()
    return res


@auth_router.post("/verify-email/resend", status_code=status.HTTP_202_ACCEPTED)
def resend_verification(
    uow: Annotated[UnitOfWork, Depends(get_uow)],
    current_user: Annotated[User | None, Depends(get_optional_current_user)] = None,
    payload: ResendVerificationRequest | None = None,
) -> dict[str, str]:
    AuthService.resend_verification(
        uow.session,
        current_user=current_user,
        email=str(payload.email) if payload and payload.email else None,
    )
    uow.commit()
    return {"status": "accepted"}


@auth_router.post("/password-reset/request", status_code=status.HTTP_202_ACCEPTED)
def request_password_reset(
    payload: PasswordResetRequest,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, str]:
    AuthService.request_password_reset(uow.session, email=str(payload.email))
    uow.commit()
    return {"message": "If the account exists, a password reset email has been queued."}


@auth_router.post("/password-reset/confirm", status_code=status.HTTP_200_OK)
def confirm_password_reset(
    payload: PasswordResetConfirmRequest,
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, str]:
    AuthService.confirm_password_reset(uow.session, token=payload.token, new_password=payload.new_password)
    uow.commit()
    return {"message": "Password updated successfully. You may now sign in."}
