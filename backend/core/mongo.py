"""MongoDB connection, collection setup and index initialization."""
from __future__ import annotations

import threading
from dataclasses import dataclass

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import CollectionInvalid, PyMongoError

from core.config import Config, get_config

COLLECTIONS = {
    "UserProfile": "userprofiles",
    "Education": "educations",
    "WorkExperience": "workexperiences",
    "Skill": "skills",
    "Certification": "certifications",
    "JobPreferences": "jobpreferences",
    "Resume": "resumes",
}
SEQUENCE_NAMES = frozenset([*COLLECTIONS, "Project"])
SEQUENCE_COLLECTION = "public_id_sequences"

_lock = threading.Lock()
_state: "MongoState | None" = None


@dataclass(frozen=True)
class MongoState:
    client: MongoClient
    db: Database
    config: Config

    def collection(self, name: str) -> Collection:
        if name in COLLECTIONS:
            return self.db[COLLECTIONS[name]]
        if name == SEQUENCE_COLLECTION:
            return self.db[SEQUENCE_COLLECTION]
        raise KeyError(name)

    @property
    def profiles(self) -> Collection:
        return self.collection("UserProfile")


def _create_collection(db: Database, name: str) -> None:
    try:
        db.create_collection(name)
    except CollectionInvalid:
        pass


def _create_indexes(db: Database) -> None:
    profiles = db[COLLECTIONS["UserProfile"]]
    profiles.create_index([("publicId", ASCENDING)], unique=True)
    profiles.create_index([("singletonKey", ASCENDING)], unique=True)

    for name in ("Education", "WorkExperience", "Skill", "Certification"):
        collection = db[COLLECTIONS[name]]
        collection.create_index([("publicId", ASCENDING)], unique=True)
        collection.create_index([("profileId", ASCENDING), ("publicId", ASCENDING)])

    preferences = db[COLLECTIONS["JobPreferences"]]
    preferences.create_index([("publicId", ASCENDING)], unique=True)
    preferences.create_index([("profileId", ASCENDING)], unique=True)

    resumes = db[COLLECTIONS["Resume"]]
    resumes.create_index([("publicId", ASCENDING)], unique=True)
    resumes.create_index(
        [("profileId", ASCENDING), ("uploadedAt", DESCENDING), ("publicId", DESCENDING)]
    )
    resumes.create_index(
        [("profileId", ASCENDING), ("isPrimary", ASCENDING)],
        unique=True,
        partialFilterExpression={"isPrimary": True},
    )


def _initialize_sequences(db: Database) -> None:
    collection = db[SEQUENCE_COLLECTION]
    for name in SEQUENCE_NAMES:
        try:
            collection.update_one(
                {"_id": name},
                {"$setOnInsert": {"value": 0}},
                upsert=True,
            )
        except PyMongoError:
            # A concurrent startup may have inserted the same sequence.
            if collection.find_one({"_id": name}) is None:
                raise


def connect(uri: str | None = None, config: Config | None = None) -> MongoState:
    config = config or get_config()
    uri = uri or config.mongo_uri
    client = MongoClient(
        uri,
        serverSelectionTimeoutMS=4000,
        connectTimeoutMS=4000,
        socketTimeoutMS=20000,
        tz_aware=True,
    )
    try:
        client.admin.command("ping")
        # pymongo validates the URI and resolves the database name.
        db = client.get_default_database()
        if db is None:
            raise RuntimeError("MONGODB_URI must name a database.")
        if uri.startswith("mongodb+srv:") and db.name != "ai_filler":
            raise RuntimeError("Unexpected Atlas database.")
        for name in COLLECTIONS.values():
            _create_collection(db, name)
        _create_collection(db, SEQUENCE_COLLECTION)
        _create_indexes(db)
        _initialize_sequences(db)
        return MongoState(client=client, db=db, config=config)
    except Exception:
        client.close()
        raise


def get_state() -> MongoState:
    global _state
    if _state is None:
        with _lock:
            if _state is None:
                _state = connect()
    return _state


def reset_state() -> None:
    global _state
    with _lock:
        if _state is not None:
            _state.client.close()
        _state = None


def database_ready(state: MongoState) -> bool:
    try:
        result = state.client.admin.command("hello", maxTimeMS=1000)
        return bool(result.get("isWritablePrimary") and result.get("setName"))
    except PyMongoError:
        return False
