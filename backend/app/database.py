import logging
from typing import Optional, Any
from app.config import settings

logger = logging.getLogger("anvix.database")

supabase: Optional[Any] = None

url = settings.supabase_url.strip()
key = (settings.supabase_service_role_key or settings.supabase_service_key or settings.supabase_anon_key).strip()

if url and key and not url.startswith("https://your-project") and not key.startswith("your-"):
    try:
        from supabase import create_client
        supabase = create_client(url, key)
        logger.info("Connected to Supabase successfully.")
    except Exception as e:
        logger.warning(f"Could not initialize live Supabase client: {e}. Running in local resilient mode.")
else:
    logger.info("Supabase credentials not configured or set to placeholder. Running with in-memory resilient storage.")
