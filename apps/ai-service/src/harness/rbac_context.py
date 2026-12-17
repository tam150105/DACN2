from dataclasses import dataclass
from typing import Optional
from fastapi import HTTPException, status

from .schemas import ContextScope, UserRole


@dataclass(frozen=True)
class RBACContext:
    role: UserRole
    scope: ContextScope
    shop_id: Optional[str]
    can_view_internal_shop_data: bool = False


def build_rbac_context(
    role: UserRole, scope: ContextScope, shop_id: Optional[str]
) -> RBACContext:
    """
    Layer 4 (RBAC_FILTER): Validate scope/shopId rules (`BR-AH-01`, `BR-AH-04`).
    Buyer AI Harness tools NEVER have access to internal shop management data or INACTIVE products.
    """
    if scope == ContextScope.SHOP_SCOPED and not (shop_id and shop_id.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="shopId là bắt buộc khi contextScope = SHOP_SCOPED (BR-AH-01).",
        )

    return RBACContext(
        role=role,
        scope=scope,
        shop_id=shop_id.strip() if shop_id else None,
        can_view_internal_shop_data=False,
    )
