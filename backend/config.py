from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    mongodb_uri: str
    db_name: str = "safeguard"
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60
    cors_origins: str = "http://127.0.0.1:5500"
    environment: str = "development"  # set to "production" when hosted

    # Face Lock (passkeys). For the hosted site, set these to your real website address.
    webauthn_rp_id: str = "localhost"
    webauthn_rp_name: str = "SAFEGUARD"
    webauthn_origins: str = "http://localhost:8000,http://localhost:5500"

    # Email (Brevo). If empty, codes are printed in the terminal in development mode.
    brevo_api_key: str = ""
    mail_sender_email: str = ""
    mail_sender_name: str = "SAFEGUARD"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()