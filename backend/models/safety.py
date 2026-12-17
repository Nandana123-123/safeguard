from typing import Literal
from pydantic import BaseModel, Field


class SafetyCheck(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    source: Literal["web", "extension", "simulation"] = "web"


class SafetyEventCreate(BaseModel):
    kind: Literal["help_request", "report"]