from slowapi import Limiter
from slowapi.util import get_remote_address

# Default for every route: 120 requests per minute per IP address.
# Login and register routes get stricter limits.
limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])