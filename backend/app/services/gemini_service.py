"""Asynchronous Google Gemini API communication service."""

import asyncio
import logging
import random
import time
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import httpx
from google import genai
from google.genai import types
from google.genai.errors import APIError

from app.core.config import Settings

logger = logging.getLogger(__name__)


class GeminiServiceError(RuntimeError):
    """Base error for Gemini service failures safe to expose to API layers."""
    pass


class GeminiConfigurationError(GeminiServiceError):
    """Raised when a Gemini request is attempted without required configuration."""
    pass


class GeminiStreamError(GeminiServiceError):
    """Raised when Gemini generation cannot be completed."""

    def __init__(
        self,
        message: str,
        *,
        http_status_code: int | None = None,
        retry_after_seconds: float | None = None,
    ) -> None:
        super().__init__(message)
        self.http_status_code = http_status_code
        self.retry_after_seconds = retry_after_seconds


class GeminiService:
    """Service responsible for sending prompts and streaming responses from Google's Gemini models."""

    def __init__(self, settings: Settings) -> None:
        api_key = settings.google_api_key.get_secret_value() if settings.google_api_key else None
        if not api_key:
            raise GeminiConfigurationError("GOOGLE_API_KEY is not configured.")

        # HttpOptions.timeout is in milliseconds; use the existing bounded service setting.
        timeout_ms = max(1000, int(settings.gemini_timeout_seconds * 1000))
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        self._model = settings.gemini_model
        self._max_retries = settings.gemini_max_retries

    async def generate_text(self, *, instructions: str, input_text: str) -> str:
        """Generate a complete text block from Gemini for structured JSON parsing."""
        config = types.GenerateContentConfig(
            system_instruction=instructions
        )
        for attempt in range(self._max_retries + 1):
            try:
                response = await self._client.aio.models.generate_content(
                    model=self._model,
                    contents=input_text,
                    config=config,
                )
                return response.text or ""
            except Exception as error:
                delay_seconds = self._retry_delay(attempt, error)
                if not self._is_retryable(error) or attempt >= self._max_retries or delay_seconds is None:
                    logger.exception("Gemini non-streaming text generation failed.")
                    raise self._to_stream_error(error) from error

                logger.warning(
                    "Transient Gemini generation failure; retrying request (attempt %s of %s) in %.2f seconds.",
                    attempt + 1,
                    self._max_retries,
                    delay_seconds,
                )
                await asyncio.sleep(delay_seconds)

        raise GeminiStreamError("Gemini generation could not be completed. Please try again shortly.")

    async def stream_text(self, *, instructions: str, input_text: str) -> AsyncIterator[str]:
        """Yield text deltas for a single text block, handling retry policies and fallbacks."""
        logger.info(
            "Starting Gemini stream connection. Model: %s, Text Length: %d characters",
            self._model,
            len(input_text),
        )
        async for delta in self._stream_chunk(instructions=instructions, chunk_text=input_text):
            yield delta

    async def stream_chat(
        self,
        *,
        system_instruction: str,
        contents: list[types.Content],
        model: str | None = None,
        temperature: float | None = None,
    ) -> AsyncIterator[str]:
        """Stream a chat conversation response through Gemini."""
        model_name = model if model else self._model
        config_params = {"system_instruction": system_instruction}
        if temperature is not None:
            config_params["temperature"] = temperature
        config = types.GenerateContentConfig(**config_params)

        logger.info(
            "Starting Gemini chat stream. Model: %s, Messages count: %d, Temperature: %s",
            model_name,
            len(contents),
            temperature
        )

        start_time = time.time()
        try:
            stream = await self._client.aio.models.generate_content_stream(
                model=model_name,
                contents=contents,
                config=config,
            )
            async for chunk in stream:
                delta = chunk.text
                if delta:
                    yield delta
            logger.info("Completed Gemini chat stream in %.2f seconds.", time.time() - start_time)
        except Exception as error:
            logger.exception("Gemini chat stream failed.")
            raise GeminiStreamError(self._format_actionable_error(error)) from error

    async def _stream_chunk(self, *, instructions: str, chunk_text: str) -> AsyncIterator[str]:
        """Yield text deltas for a single chunk, retrying transient failures."""
        emitted_output = False

        for attempt in range(self._max_retries + 1):
            try:
                logger.debug("Gemini _stream_chunk: Attempt %d of %d starting API call", attempt + 1, self._max_retries + 1)
                config = types.GenerateContentConfig(
                    system_instruction=instructions
                )

                stream = await self._client.aio.models.generate_content_stream(
                    model=self._model,
                    contents=chunk_text,
                    config=config,
                )

                async for chunk in stream:
                    delta = chunk.text
                    if delta:
                        emitted_output = True
                        yield delta
                logger.debug("Gemini _stream_chunk: Chunk generation finished successfully on attempt %d", attempt + 1)
                return
            except Exception as error:
                logger.debug("Gemini _stream_chunk: Exception caught on attempt %d: %s", attempt + 1, type(error).__name__)
                
                # Attempt non-streaming fallback if streaming fails before producing output
                if not emitted_output:
                    logger.warning("Streaming failed or timed out. Attempting non-streaming fallback...")
                    try:
                        response = await self._client.aio.models.generate_content(
                            model=self._model,
                            contents=chunk_text,
                            config=config,
                        )
                        if response.text:
                            yield response.text
                            logger.debug("Gemini _stream_chunk: Fallback generation finished successfully")
                            return
                    except Exception as fallback_error:
                        logger.exception("Non-streaming fallback also failed: %s", fallback_error)

                # Raise error if retry is not possible or exhausted
                if emitted_output or not self._is_retryable(error) or attempt >= self._max_retries:
                    logger.exception("Gemini response stream failed.")
                    raise GeminiStreamError(self._format_actionable_error(error)) from error

                delay_seconds = self._retry_delay(attempt)
                logger.debug("Gemini _stream_chunk: Retry check passed. Retrying in %.2f seconds", delay_seconds)
                logger.warning(
                    "Transient Gemini failure; retrying request (attempt %s of %s) in %.2f seconds.",
                    attempt + 1,
                    self._max_retries,
                    delay_seconds,
                )
                await asyncio.sleep(delay_seconds)

        raise GeminiStreamError("The AI service request timed out after maximum retry attempts. Please try again.")

    @classmethod
    def _format_actionable_error(cls, error: Exception) -> str:
        """Format an exception into a clear, actionable user message."""
        if isinstance(error, APIError):
            if error.code == 429:
                provider_message = f"{error.status or ''} {error.message or ''}".lower()
                if "quota" in provider_message or "resource_exhausted" in provider_message:
                    return "Gemini quota is currently exhausted. Check the project quota or try again after the indicated wait."
                return "Gemini API rate limit reached (429). Please wait a moment before trying again."
            if error.code in (401, 403):
                return "Gemini API key is invalid or unauthorized (401/403). Please verify your configured API key."
            if error.code is not None and error.code >= 500:
                return f"Gemini server experienced a temporary error ({error.code}). Please try again."
            return f"Gemini API returned error ({error.code}): {error.message}"
        if isinstance(error, httpx.TimeoutException):
            return "Connection to Gemini API timed out. Please check your network and try again."
        if isinstance(error, httpx.RequestError):
            return "Network connection error while reaching Gemini API. Please verify your internet connection."
        return "An unexpected AI service error occurred. Please try again."

    @staticmethod
    def _is_retryable(error: Exception) -> bool:
        """Return whether retrying this SDK error is safe before stream output begins."""
        if isinstance(error, APIError):
            return error.code in (408, 429) or (error.code is not None and error.code >= 500)
        return isinstance(error, (httpx.RequestError, httpx.TimeoutException))

    @classmethod
    def _to_stream_error(cls, error: Exception) -> GeminiStreamError:
        """Attach safe retry metadata to a sanitized provider failure."""
        status_code = 502
        if isinstance(error, APIError):
            status_code = 429 if error.code == 429 else 503 if error.code is not None and error.code >= 500 else 502
        elif isinstance(error, httpx.TimeoutException):
            status_code = 504
        retry_after = cls._retry_after_seconds(error) if status_code in (429, 503) else None
        return GeminiStreamError(
            cls._format_actionable_error(error),
            http_status_code=status_code,
            retry_after_seconds=retry_after,
        )

    @staticmethod
    def _retry_after_seconds(error: Exception) -> float | None:
        """Read a valid provider Retry-After value, supporting seconds and HTTP dates."""
        response = getattr(error, "response", None)
        headers = getattr(response, "headers", None)
        value = headers.get("Retry-After") if headers is not None else None
        if not value:
            return None
        try:
            return max(0.0, float(value))
        except (TypeError, ValueError):
            try:
                retry_at = parsedate_to_datetime(str(value))
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=timezone.utc)
                return max(0.0, (retry_at - datetime.now(timezone.utc)).total_seconds())
            except (TypeError, ValueError, OverflowError):
                return None

    @classmethod
    def _retry_delay(cls, attempt: int, error: Exception | None = None) -> float | None:
        """Use bounded exponential backoff with jitter and honor provider timing."""
        retry_after = cls._retry_after_seconds(error) if error is not None else None
        if retry_after is not None and retry_after > 30.0:
            # Do not retry earlier than requested; surface the provider wait to the caller.
            return None
        backoff = min(8.0, 0.5 * (2**attempt))
        return max(backoff, retry_after or 0.0) + random.uniform(0, 0.25)
