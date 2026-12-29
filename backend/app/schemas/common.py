"""Shared Pydantic v2 response and pagination schemas."""

from pydantic import BaseModel, Field


class ServiceBoundaryStatus(BaseModel):
    name: str
    configured: bool
    role: str


class SystemBoundariesResponse(BaseModel):
    institution: str
    campus: str
    environment: str
    python_version: str
    services: list[ServiceBoundaryStatus]


class PaginationParams(BaseModel):
    """Validated pagination parameters shared across list endpoints."""

    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class PaginatedResponse[T](BaseModel):
    """Standard paginated response envelope."""

    items: list[T]
    total: int = Field(ge=0)
    limit: int = Field(ge=1, le=100)
    offset: int = Field(ge=0)
    has_next: bool

    @classmethod
    def create(
        cls,
        *,
        items: list[T],
        total: int,
        pagination: PaginationParams,
    ) -> PaginatedResponse[T]:
        return cls(
            items=items,
            total=total,
            limit=pagination.limit,
            offset=pagination.offset,
            has_next=(pagination.offset + len(items)) < total,
        )
