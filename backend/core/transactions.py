"""MongoDB transaction helper matching the original read/write concerns."""
from __future__ import annotations

from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

from core.mongo import get_state


def in_transaction(work):
    state = get_state()
    with state.client.start_session() as session:
        return session.with_transaction(
            lambda inner: work(inner),
            read_concern=ReadConcern("snapshot"),
            write_concern=WriteConcern("majority"),
        )
