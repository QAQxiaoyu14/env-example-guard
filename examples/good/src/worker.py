import os

# Only variables declared in ../.env.example are referenced here.
api_key = os.getenv("API_KEY")
if api_key is None:
    raise RuntimeError("API_KEY is required")
