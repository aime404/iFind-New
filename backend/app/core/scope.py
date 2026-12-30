"""Mandatory campus isolation and role-scope authorization context."""

import uuid
from dataclasses import dataclass
from typing import Literal

from app.core.errors import ForbiddenError

RoleName = Literal["student", "staff", "admin"]
VALID_ROLES: frozenset[str] = frozenset({"student", "staff", "admin"})


@dataclass(frozen=True)
class CampusScopeContext:
    """Authoritative backend campus-isolation boundary for repository & service calls."""

    actor_id: uuid.UUID | None
    role: RoleName
    allowed_campus_ids: frozenset[uuid.UUID]

    def __post_init__(self) -> None:
        if self.role not in VALID_ROLES:
            raise ForbiddenError("Invalid actor role for campus scope.")
        # Coerce defensively so mutable sets/lists passed directly cannot be mutated later.
        object.__setattr__(self, "allowed_campus_ids", frozenset(self.allowed_campus_ids))

        if not self.allowed_campus_ids:
            raise ForbiddenError("No campus scope is assigned for this actor.")
        if self.role in ("student", "staff") and len(self.allowed_campus_ids) != 1:
            raise ForbiddenError("Student and staff scopes must map to exactly one primary campus.")

    def assert_campus_access(self, campus_id: uuid.UUID | None) -> None:
        """Fail closed unless actor has access to the specified campus."""
        if campus_id is None:
            raise ForbiddenError("Campus identifier is required.")
        if campus_id not in self.allowed_campus_ids:
            raise ForbiddenError("Cross-campus access denied.")

    @classmethod
    def for_single_campus(
        cls,
        *,
        actor_id: uuid.UUID | None,
        role: RoleName,
        campus_id: uuid.UUID,
    ) -> CampusScopeContext:
        return cls(
            actor_id=actor_id,
            role=role,
            allowed_campus_ids=frozenset({campus_id}),
        )

    @classmethod
    def for_admin_campuses(
        cls,
        *,
        actor_id: uuid.UUID,
        campus_ids: set[uuid.UUID] | frozenset[uuid.UUID],
    ) -> CampusScopeContext:
        return cls(
            actor_id=actor_id,
            role="admin",
            allowed_campus_ids=frozenset(campus_ids),
        )
