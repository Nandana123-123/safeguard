import re
from pydantic import BaseModel, Field, field_validator


class ContactCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    relationship: str = Field(min_length=2, max_length=40)
    phone: str
    is_emergency: bool = False

    @field_validator("name", "relationship")
    @classmethod
    def clean_text(cls, v):
        return " ".join(v.split())

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v):
        v = v.replace(" ", "")
        if not re.fullmatch(r"(\+91)?[6-9]\d{9}", v):
            raise ValueError("Please enter a valid 10-digit Indian mobile number.")
        return v