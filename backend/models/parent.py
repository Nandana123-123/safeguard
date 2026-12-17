import re
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class ParentRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    mobile: str
    password: str = Field(min_length=8, max_length=64)
    confirm_password: str
    consent: bool

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v):
        return v.strip()

    @field_validator("mobile")
    @classmethod
    def check_mobile(cls, v):
        v = v.replace(" ", "")
        if not re.fullmatch(r"(\+91)?[6-9]\d{9}", v):
            raise ValueError("Please enter a valid 10-digit Indian mobile number.")
        return v

    @field_validator("password")
    @classmethod
    def check_password(cls, v):
        if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
            raise ValueError("Password must include both letters and numbers.")
        return v

    @model_validator(mode="after")
    def check_match_and_consent(self):
        if self.password != self.confirm_password:
            raise ValueError("The two passwords do not match.")
        if not self.consent:
            raise ValueError("Parent consent is required.")
        return self


class ParentLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=64)