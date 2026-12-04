"""Production startup must not depend on a build-time Node installation."""
import importlib.util
from pathlib import Path
import sys

import pytest


@pytest.fixture
def launcher(tmp_path, monkeypatch):
    source = Path(__file__).resolve().parents[1] / 'scripts' / 'launch.py'
    spec = importlib.util.spec_from_file_location('marketpilot_launcher', source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(module, 'ROOT', tmp_path)
    monkeypatch.setattr(module, 'LOCAL', tmp_path / '.local')
    module.LOCAL.mkdir()
    for name in ['tsconfig.base.json', 'package-lock.json']:
        (tmp_path / name).write_text('{}')
    for app in ['customer-web', 'supermarket-web']:
        folder = tmp_path / 'apps' / app
        (folder / 'dist').mkdir(parents=True)
        (folder / 'dist/index.html').write_text('<html></html>')
        (folder / 'index.html').write_text('<html></html>')
    monkeypatch.setattr(module, 'node_executable', lambda: sys.executable)
    monkeypatch.setattr(module, 'frontend_ready', lambda: True)
    monkeypatch.setattr(module, 'run', lambda *args, **kwargs: None)
    module.prepare_frontend()

    def missing_node():
        raise RuntimeError('Node unavailable')

    monkeypatch.setattr(module, 'node_executable', missing_node)
    return module


def test_unchanged_build_runs_without_node(launcher):
    launcher.prepare_frontend()


@pytest.mark.parametrize('reason', ['source_changed', 'missing_build', 'forced'])
def test_rebuild_still_requires_node(launcher, reason):
    if reason == 'source_changed':
        (launcher.ROOT / 'apps/customer-web/index.html').write_text('changed')
    if reason == 'missing_build':
        (launcher.ROOT / 'apps/customer-web/dist/index.html').unlink()
    with pytest.raises(RuntimeError, match='Node unavailable'):
        launcher.prepare_frontend(rebuild=reason == 'forced')
