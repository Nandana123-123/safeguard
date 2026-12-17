from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


class MoodCreate(BaseModel):
    mood: Literal["happy", "sad", "angry", "worried", "confused", "lonely", "excited"]
    note: Optional[str] = Field(default=None, max_length=300)
    needs_help: bool = False

    @field_validator("note")
    @classmethod
    def clean_note(cls, v):
        if v is None:
            return None
        v = v.strip()
        return v or None