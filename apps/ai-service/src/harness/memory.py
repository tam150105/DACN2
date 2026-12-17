from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass
class ConversationTurn:
    role: str  # "user" | "assistant"
    content: str
    last_product_query: Optional[str] = None
    recommended_product_ids: List[str] = field(default_factory=list)
    referenced_product_ids: List[str] = field(default_factory=list)


class SessionMemoryStore:
    """
    Sliding-window conversation memory keyed by `(session_id, scope, shop_id)`.
    Scoping the key by `(scope, shop_id)` prevents cross-shop context leakage.
    """

    def __init__(self, max_turns: int = 6) -> None:
        self.max_turns = max_turns
        self._sessions: Dict[str, List[ConversationTurn]] = {}

    @staticmethod
    def _make_key(session_id: str, scope: str, shop_id: Optional[str]) -> str:
        return f"{session_id}:{scope}:{shop_id or 'ALL'}"

    def get_history(
        self, session_id: Optional[str], scope: str, shop_id: Optional[str]
    ) -> List[ConversationTurn]:
        if not session_id:
            return []
        return list(self._sessions.get(self._make_key(session_id, scope, shop_id), []))

    def append_turn(
        self,
        session_id: Optional[str],
        scope: str,
        shop_id: Optional[str],
        role: str,
        content: str,
        last_product_query: Optional[str] = None,
        recommended_product_ids: Optional[List[str]] = None,
        referenced_product_ids: Optional[List[str]] = None,
    ) -> None:
        if not session_id:
            return
        key = self._make_key(session_id, scope, shop_id)
        turns = self._sessions.setdefault(key, [])
        turns.append(
            ConversationTurn(
                role=role,
                content=content,
                last_product_query=last_product_query,
                recommended_product_ids=list(recommended_product_ids or []),
                referenced_product_ids=list(referenced_product_ids or []),
            )
        )
        if len(turns) > self.max_turns:
            self._sessions[key] = turns[-self.max_turns :]

    def get_last_recommended_product_ids(
        self, session_id: Optional[str], scope: str, shop_id: Optional[str]
    ) -> List[str]:
        if not session_id:
            return []
        history = self.get_history(session_id, scope, shop_id)
        for turn in reversed(history):
            if turn.recommended_product_ids:
                return list(turn.recommended_product_ids)
        return []

    def resolve_followup_query(
        self,
        session_id: Optional[str],
        scope: str,
        shop_id: Optional[str],
        message: str,
        history: Optional[List[ConversationTurn]] = None,
    ) -> str:
        """
        If the user asks a follow-up like 'Cái đó còn size M không?',
        enrich the search query using the previous turn's product context.
        """
        if not session_id:
            return message
        lowered = message.lower()
        followup_markers = ["cái đó", "sản phẩm đó", "nó ", "mẫu đó", "loại này", "còn size", "màu khác"]
        if not any(m in lowered for m in followup_markers):
            return message

        if history is None:
            history = self.get_history(session_id, scope, shop_id)
        for turn in reversed(history):
            if turn.last_product_query:
                return f"{turn.last_product_query} {message}"
        return message

    def clear(self) -> None:
        self._sessions.clear()


session_memory = SessionMemoryStore(max_turns=6)
