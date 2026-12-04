"""Start a browser-test server with a fresh, disposable database."""
import os
from pathlib import Path
import sys
import tempfile
import uvicorn

if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='marketpilot-browser-') as directory:
        os.environ.update(DATABASE_URL='sqlite:///' + (Path(directory) / 'test.db').as_posix(),
                          MOCK_AI='true', APP_ENV='production', ADMIN_TOKEN='browser-test-token')
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'services/api'))
        uvicorn.run('app.main:app', host='127.0.0.1', port=8765)
