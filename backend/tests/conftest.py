import os
from pathlib import Path
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

# Configure isolated test DB before importing app
TEST_DB_PATH = Path(__file__).resolve().parent / "test_pitchpulse.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["SIMULATOR_ENABLED"] = "false"
os.environ["LLM_PROVIDER"] = "mock"
os.environ["OVERS_PER_INNINGS"] = "2"

from app.config import get_settings  # noqa: E402
get_settings.cache_clear()

from app.db import Base, engine  # noqa: E402
from app.main import app, chat_rate_limiter, simulator  # noqa: E402


@pytest_asyncio.fixture(autouse=True)
async def reset_database():
    if TEST_DB_PATH.exists():
        try:
            await engine.dispose()
            TEST_DB_PATH.unlink()
        except OSError:
            pass

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    chat_rate_limiter.reset()
    await simulator.ensure_demo_match()
    yield
    await engine.dispose()
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


@pytest_asyncio.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
