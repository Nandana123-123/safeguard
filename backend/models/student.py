import re
from pydantic import BaseModel, Field, field_validator, model_validator


class StudentCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=60)
    age: int = Field(ge=5, le=17)
    consent: bool

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v):
        return " ".join(v.split())

    @field_validator("consent")
    @classmethod
    def must_consent(cls, v):
        if not v:
            raise ValueError("Parent consent is required to add a child.")
        return v


def _clean_id(v: str) -> str:
    v = v.strip().upper()
    if not re.fullmatch(r"SG-[A-Z0-9]{6}", v):
        raise ValueError("Please enter a valid Safety ID, like SG-K7M2QX.")
    return v


def _clean_pin(v: str) -> str:
    if not re.fullmatch(r"\d{6}", v):
        raise ValueError("PIN must be exactly 6 digits.")
    return v


class StudentLogin(BaseModel):
    safety_id: str
    pin: str

    @field_validator("safety_id")
    @classmethod
    def check_id(cls, v):
        return _clean_id(v)

    @field_validator("pin")
    @classmethod
    def check_pin(cls, v):
        return _clean_pin(v)


class StudentActivate(StudentLogin):
    confirm_pin: str

    @model_validator(mode="after")
    def pins_match(self):
        if self.pin != self.confirm_pin:
            raise ValueError("The two PINs do not match.")
        return self