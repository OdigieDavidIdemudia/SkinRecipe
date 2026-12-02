from typing import Any


class ScanError(Exception):
    """A user-recoverable scan failure."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        retake: bool = False,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retake = retake
        self.details = details or {}

    def as_detail(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "message": self.message,
            "retake": self.retake,
            **self.details,
        }
