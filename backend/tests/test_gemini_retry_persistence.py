"""Bounded provider retry and saved-material persistence tests."""

import uuid
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from google.genai.errors import APIError
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.study_materials import _generation_http_exception
from app.db.session import Base
from app.models.notebook import Notebook
from app.models.study_material import StudyMaterial
from app.models.user import User
from app.schemas.study_material import StudyGuideGenerateRequest
from app.services.gemini_service import GeminiService, GeminiStreamError
from app.services.notebook_study_service import NotebookStudyService


class FakeModels:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = 0

    async def generate_content(self, **_kwargs):
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return SimpleNamespace(text=outcome)


def provider_error(code: int, retry_after: str | None = None) -> APIError:
    headers = {"Retry-After": retry_after} if retry_after is not None else {}
    response = httpx.Response(
        code,
        headers=headers,
        request=httpx.Request("POST", "https://generativelanguage.googleapis.com/test"),
    )
    message = "Resource exhausted: quota exceeded" if code == 429 else "Temporary provider failure"
    return APIError(code, {"error": {"message": message, "status": "RESOURCE_EXHAUSTED" if code == 429 else "UNAVAILABLE"}}, response)


def gemini_service(outcomes, max_retries: int = 2) -> tuple[GeminiService, FakeModels]:
    models = FakeModels(outcomes)
    service = object.__new__(GeminiService)
    service._client = SimpleNamespace(aio=SimpleNamespace(models=models))
    service._model = "gemini-2.5-flash"
    service._max_retries = max_retries
    service._allowed_models = {"gemini-2.5-flash"}
    return service, models


class GeminiRetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_persistent_text_retries_503_and_honors_retry_after(self):
        service, models = gemini_service([provider_error(503, "3"), "generated report"])
        with (
            patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock) as sleep,
            patch("app.services.gemini_service.random.uniform", return_value=0),
        ):
            result = await service.generate_text(instructions="instructions", input_text="source")

        self.assertEqual(result, "generated report")
        self.assertEqual(models.calls, 2)
        sleep.assert_awaited_once_with(3.0)

    async def test_quota_exhaustion_retries_are_bounded_and_keep_actionable_metadata(self):
        service, models = gemini_service([provider_error(429, "2") for _ in range(4)], max_retries=2)
        with (
            patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock) as sleep,
            patch("app.services.gemini_service.random.uniform", return_value=0),
        ):
            with self.assertRaises(GeminiStreamError) as caught:
                await service.generate_text(instructions="instructions", input_text="source")

        self.assertEqual(models.calls, 3)
        self.assertEqual(sleep.await_count, 2)
        self.assertEqual(caught.exception.http_status_code, 429)
        self.assertEqual(caught.exception.retry_after_seconds, 2)
        self.assertIn("quota", str(caught.exception).lower())
        response = _generation_http_exception(caught.exception)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.headers["Retry-After"], "2")
        self.assertIn("quota", response.detail.lower())

    async def test_long_retry_after_is_forwarded_without_early_automatic_retry(self):
        service, models = gemini_service([provider_error(503, "120"), "must not be used"])
        with patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock) as sleep:
            with self.assertRaises(GeminiStreamError) as caught:
                await service.generate_text(instructions="instructions", input_text="source")

        self.assertEqual(models.calls, 1)
        sleep.assert_not_awaited()
        self.assertEqual(caught.exception.retry_after_seconds, 120)

    async def test_non_retryable_provider_error_is_not_retried(self):
        service, models = gemini_service([provider_error(400), "must not be used"])
        with patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock) as sleep:
            with self.assertRaises(GeminiStreamError):
                await service.generate_text(instructions="instructions", input_text="source")
        self.assertEqual(models.calls, 1)
        sleep.assert_not_awaited()


class SavedGenerationPersistenceTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.db = Session(self.engine)
        self.user = User(
            id=uuid.uuid4(),
            email=f"retry-{uuid.uuid4().hex}@example.com",
            password_hash="test-hash",
        )
        self.notebook = Notebook(id=uuid.uuid4(), user_id=self.user.id, title="Retry notebook")
        self.db.add_all([self.user, self.notebook])
        self.db.commit()

    async def asyncTearDown(self):
        self.db.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    async def test_provider_retry_persists_one_completed_output(self):
        gemini, _ = gemini_service([provider_error(503), "Generated grounded notes"])
        service = object.__new__(NotebookStudyService)
        service._gemini_service = gemini
        grounding = (self.notebook, "grounding", [], False, [], [])

        with (
            patch.object(NotebookStudyService, "_assemble_notebook_grounding", return_value=grounding),
            patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock),
            patch("app.services.gemini_service.random.uniform", return_value=0),
        ):
            material = await service.generate_study_guide(
                notebook_id=self.notebook.id,
                user_id=self.user.id,
                request=StudyGuideGenerateRequest(),
                db=self.db,
            )

        self.assertEqual(material.generation_status, "completed")
        self.assertEqual(material.content, "Generated grounded notes")
        count = self.db.scalar(select(func.count()).select_from(StudyMaterial))
        self.assertEqual(count, 1)

    async def test_exhausted_provider_failure_persists_no_successful_output(self):
        gemini, _ = gemini_service([provider_error(503) for _ in range(3)], max_retries=2)
        service = object.__new__(NotebookStudyService)
        service._gemini_service = gemini
        grounding = (self.notebook, "grounding", [], False, [], [])

        with (
            patch.object(NotebookStudyService, "_assemble_notebook_grounding", return_value=grounding),
            patch("app.services.gemini_service.asyncio.sleep", new_callable=AsyncMock),
            patch("app.services.gemini_service.random.uniform", return_value=0),
        ):
            with self.assertRaises(GeminiStreamError):
                await service.generate_study_guide(
                    notebook_id=self.notebook.id,
                    user_id=self.user.id,
                    request=StudyGuideGenerateRequest(),
                    db=self.db,
                )

        count = self.db.scalar(select(func.count()).select_from(StudyMaterial))
        self.assertEqual(count, 0)
