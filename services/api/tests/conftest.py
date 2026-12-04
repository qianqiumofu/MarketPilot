import os
import tempfile
from pathlib import Path

_database_dir = tempfile.TemporaryDirectory(prefix="marketpilot-tests-")
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(_database_dir.name) / "test.db").as_posix()
os.environ["MOCK_AI"] = "true"
os.environ["APP_ENV"] = "development"
os.environ["ADMIN_TOKEN"] = ""


def pytest_sessionfinish(session, exitstatus):
    _database_dir.cleanup()
