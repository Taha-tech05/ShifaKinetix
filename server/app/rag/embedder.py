"""Turning text into vectors for the pgvector store. Draft, awaiting clinician review. Demo only, not for real patients.

An embedder maps a sentence to a list of numbers so that similar meanings are close together. Two rules:

  * The model runs on THIS machine (fastembed, ONNX). No chunk and no query is ever sent to an outside service: StatPearls is
    CC BY-NC-ND and the textbooks are allowed by a team decision only, so their text stays local.
  * `fastembed` is an OPTIONAL dependency (server/requirements-rag.txt). Without it `FastEmbedder` raises
    `EmbedderUnavailableError` and retrieval is simply absent, exactly as when no corpus is configured. The model files are
    downloaded once, on first use (about 130 MB for the default).

Tests use `HashEmbedder`, a deterministic stand-in with no download: it only has to show that the store's mechanics (region
scoping, source filter, ranking order, refusals) work. It says nothing about retrieval quality; that needs the real model.
"""

import hashlib
import math
import os
import re
from collections.abc import Sequence
from typing import Protocol

#: A small English retrieval model (384 numbers per text). Override with RAG_EMBED_MODEL; the stored model name is checked on search.
DEFAULT_MODEL = "BAAI/bge-small-en-v1.5"
MODEL_ENV = "RAG_EMBED_MODEL"
_KNOWN_DIMENSIONS = {"BAAI/bge-small-en-v1.5": 384, "BAAI/bge-base-en-v1.5": 768, "sentence-transformers/all-MiniLM-L6-v2": 384}


class EmbedderUnavailableError(RuntimeError):
    """The embedding model cannot be loaded (fastembed not installed, or the model could not be fetched)."""


class Embedder(Protocol):
    name: str
    dim: int

    def embed_passages(self, texts: Sequence[str]) -> list[list[float]]: ...

    def embed_query(self, text: str) -> list[float]: ...


class FastEmbedder:
    """fastembed's local ONNX model. Loaded on first use, so importing this module never needs the package."""

    def __init__(self, model: str | None = None) -> None:
        self.name = (model or os.environ.get(MODEL_ENV, "").strip() or DEFAULT_MODEL)
        self._model = None
        self._dim = _KNOWN_DIMENSIONS.get(self.name)

    def _load(self):
        if self._model is None:
            try:
                from fastembed import TextEmbedding
            except ImportError as problem:
                raise EmbedderUnavailableError(
                    "fastembed is not installed. Run: pip install -r requirements-rag.txt") from problem
            try:
                self._model = TextEmbedding(model_name=self.name)
            except Exception as problem:
                raise EmbedderUnavailableError(f"could not load the embedding model {self.name!r}: {problem}") from problem
        return self._model

    @property
    def dim(self) -> int:
        if self._dim is None:  # a model not in the table: ask it once
            self._dim = len(self.embed_query("dimension probe"))
        return self._dim

    def embed_passages(self, texts: Sequence[str]) -> list[list[float]]:
        return [[float(x) for x in v] for v in self._load().passage_embed(list(texts))]

    def embed_query(self, text: str) -> list[float]:
        return [float(x) for x in next(iter(self._load().query_embed([text])))]


_WORD = re.compile(r"\w+", re.UNICODE)


class HashEmbedder:
    """Deterministic, offline stand-in for tests: a normalised bag of hashed words. Shared words mean a higher similarity."""

    def __init__(self, dim: int = 384, name: str = "test-hash-embedder") -> None:
        self.dim, self.name = dim, name

    def _vector(self, text: str) -> list[float]:
        v = [0.0] * self.dim
        for word in _WORD.findall(text.casefold()):
            v[int.from_bytes(hashlib.sha256(word.encode("utf-8")).digest()[:4], "big") % self.dim] += 1.0
        norm = math.sqrt(sum(x * x for x in v))
        return [x / norm for x in v] if norm else v

    def embed_passages(self, texts: Sequence[str]) -> list[list[float]]:
        return [self._vector(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._vector(text)


def vector_literal(vector: Sequence[float]) -> str:
    """The text form pgvector reads: [0.1,0.2,...]. Only finite numbers are allowed; anything else is a bug, not a value."""
    if not vector or not all(math.isfinite(x) for x in vector):
        raise ValueError("an embedding must be a non-empty list of finite numbers")
    return "[" + ",".join(f"{x:.7g}" for x in vector) + "]"
