"""Shared Pydantic v2 response schemas."""

from pydantic import BaseModel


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
