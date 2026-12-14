"""MongoDB transaction helper matching the original read/write concerns."""
from __future__ import annotations

from pymongo import ReadConcern, WriteConcern

from core.mongo import get_state


def in_transaction(work):
    state = get_state()
    with state.client.start_session() as session:
        return session.with_transaction(
            lambda inner: work(inner),
            read_concern=ReadConcern("snapshot"),
            write_concern=WriteConcern("majority"),
        )
