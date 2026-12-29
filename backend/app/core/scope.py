"""Mandatory campus isolation and role-scope authorization context."""

import uuid
from dataclasses import dataclass
from typing import Literal

from app.core.errors import ForbiddenError

RoleName = Literal["student", "staff", "admin", "super_admin"]
VALID_ROLES: frozenset[str] = frozenset({"student", "staff", "admin", "super_admin"})


@dataclass(frozen=True)
class CampusScopeContext:
    """Authoritative backend campus-isolation boundary for repository & service calls."""

    actor_id: uuid.UUID | None
    role: RoleName
    allowed_campus_ids: frozenset[uuid.UUID]
    institution_wide: bool = False

    def __post_init__(self) -> None:
        if self.role not in VALID_ROLES:
            raise ForbiddenError("Invalid actor role for campus scope.")
        # Coerce defensively so mutable sets/lists passed directly cannot be mutated later.
        object.__setattr__(self, "allowed_campus_ids", frozenset(self.allowed_campus_ids))

        if self.institution_wide:
            if self.role != "super_admin":
                raise ForbiddenError("Institution-wide scope is restricted to super_admin.")
            if self.actor_id is None:
                raise ForbiddenError("Institution-wide super_admin scope requires an attributable actor_id.")
        else:
            if not self.allowed_campus_ids:
                raise ForbiddenError("No campus scope is assigned for this actor.")
            if self.role in ("student", "staff") and len(self.allowed_campus_ids) != 1:
                raise ForbiddenError("Student and staff scopes must map to exactly one primary campus.")

    def assert_campus_access(self, campus_id: uuid.UUID | None) -> None:
        """Fail closed unless actor has institution-wide super_admin scope or assigned campus."""
        if campus_id is None:
            raise ForbiddenError("Campus identifier is required.")
        if self.institution_wide:
            if self.role != "super_admin":
                raise ForbiddenError("Institution-wide scope is restricted to super_admin.")
            return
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
            institution_wide=False,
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
            institution_wide=False,
        )

    @classmethod
    def for_super_admin(
        cls,
        *,
        actor_id: uuid.UUID,
        campus_id: uuid.UUID | None = None,
    ) -> CampusScopeContext:
        if campus_id is not None:
            return cls(
                actor_id=actor_id,
                role="super_admin",
                allowed_campus_ids=frozenset({campus_id}),
                institution_wide=False,
            )
        return cls(
            actor_id=actor_id,
            role="super_admin",
            allowed_campus_ids=frozenset(),
            institution_wide=True,
        )
