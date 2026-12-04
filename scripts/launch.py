"""Double-click launcher. Uses only the standard library before setup."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / '.local'
VENV = ROOT / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
LOG = None


def say(message):
    print(message, flush=True)
    if LOG:
        LOG.write(message + '\n')
        LOG.flush()


def run(command, cwd=ROOT, env=None):
    env = {**(env if env is not None else os.environ), 'PYTHONIOENCODING': 'utf-8', 'PYTHONUTF8': '1'}
    process = subprocess.Popen([str(x) for x in command], cwd=cwd, env=env,
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                               encoding='utf-8', errors='replace')
    for line in process.stdout:
        say(line.rstrip())
    if process.wait():
        raise RuntimeError('步骤执行失败，请查看上方错误；解决后重新双击即可继续。')


def python_ready():
    if not VENV.is_file():
        return False
    result = subprocess.run([str(VENV), '-c',
        'import fastapi,uvicorn,multipart,pydantic_settings,httpx,socksio,pytest,PIL'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    stamp = LOCAL / 'python-requirements.sha256'
    return result.returncode == 0 and stamp.is_file() and stamp.read_text() == requirements_hash()


def requirements_hash():
    return hashlib.sha256((ROOT / 'services/api/requirements.txt').read_bytes()).hexdigest()


def prepare_python():
    if python_ready():
        say('Python 环境已就绪。')
        return
    say('首次准备 Python 环境（需要联网，之后启动会复用）…')
    if not VENV.is_file():
        run([sys.executable, '-m', 'venv', ROOT / '.venv'])
    run([VENV, '-m', 'pip', 'install', '-r', ROOT / 'services/api/requirements.txt',
         '--disable-pip-version-check'])
    (LOCAL / 'python-requirements.sha256').write_text(requirements_hash())


def node_executable():
    candidates = [shutil.which('node')]
    try:
        candidates.append(json.loads((LOCAL / 'runtime.json').read_text())['node'])
    except (OSError, ValueError, KeyError):
        pass
    for base in [os.environ.get('ProgramFiles'), os.environ.get('ProgramFiles(x86)')]:
        if base:
            candidates.append(str(Path(base) / 'nodejs/node.exe'))
    for candidate in candidates:
        if not candidate or not Path(candidate).is_file():
            continue
        version = subprocess.check_output([candidate, '--version'], text=True).strip().lstrip('v')
        parts = tuple(int(x) for x in version.split('.')[:2])
        if parts >= (22, 12):
            (LOCAL / 'runtime.json').write_text(json.dumps({'node': candidate}))
            return candidate
    raise RuntimeError('未找到 Node.js 22.12 以上版本。请安装 Node.js LTS 后重新双击。')


def frontend_ready():
    return all((ROOT / p).is_file() for p in [
        'node_modules/vite/bin/vite.js', 'node_modules/typescript/bin/tsc',
        'node_modules/react/package.json', 'node_modules/@vitejs/plugin-react/package.json'])


def prepare_frontend(rebuild=False):
    # Build directly: copied node_modules may lack Windows npm shims/workspace links.
    digest = hashlib.sha256()
    files = [ROOT / 'tsconfig.base.json', ROOT / 'package-lock.json']
    for folder in ['apps/customer-web', 'apps/supermarket-web', 'packages/contracts', 'packages/browser']:
        files.extend(p for p in (ROOT / folder).rglob('*') if p.is_file()
                     and not {'node_modules', 'dist'}.intersection(p.relative_to(ROOT / folder).parts)
                     and p.suffix in {'.ts', '.tsx', '.js', '.css', '.html', '.json', '.png', '.jpg', '.webp', '.svg'})
    for path in sorted(set(files)):
        digest.update(path.relative_to(ROOT).as_posix().encode())
        digest.update(path.read_bytes())
    fingerprint = digest.hexdigest()
    stamp = LOCAL / 'frontend.sha256'
    if (not rebuild and stamp.is_file() and stamp.read_text() == fingerprint
            and all((ROOT / f'apps/{app}/dist/index.html').is_file()
                    for app in ['customer-web', 'supermarket-web'])):
        say('网页已就绪，无需重新构建。')
        return
    # Serving an unchanged production build only needs Python. A cached Node
    # path may disappear when the application providing it is updated.
    node = node_executable()
    env = {**os.environ, 'PATH': str(Path(node).parent) + os.pathsep + os.environ.get('PATH', '')}
    if not frontend_ready():
        npm = shutil.which('npm.cmd') or shutil.which('npm')
        sibling = Path(node).parent / 'npm.cmd'
        if not npm and sibling.is_file():
            npm = str(sibling)
        if not npm:
            raise RuntimeError('缺少前端依赖和 npm。请安装包含 npm 的 Node.js LTS，然后重新双击。')
        say('首次安装网页依赖（需要联网）…')
        run([npm, 'install', '--no-audit', '--no-fund'], env=env)
    say('正在生成顾客端和超市工作台…')
    for app in ['customer-web', 'supermarket-web']:
        folder = ROOT / 'apps' / app
        run([node, ROOT / 'node_modules/typescript/bin/tsc', '--noEmit'], cwd=folder, env=env)
        run([node, ROOT / 'node_modules/vite/bin/vite.js', 'build'], cwd=folder, env=env)
    stamp.write_text(fingerprint)


def ready(port):
    try:
        # Ignore system proxy settings for this local readiness check.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f'http://127.0.0.1:{port}/health', timeout=1) as response:
            return json.load(response).get('status') == 'ok'
    except (OSError, ValueError):
        return False


def choose_port():
    for port in range(8000, 8021):
        with socket.socket() as sock:
            try:
                sock.bind(('127.0.0.1', port))
                return port
            except OSError:
                continue
    raise RuntimeError('8000～8020 端口均被占用，请关闭不用的服务后重试。')


def main():
    global LOG
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--admin', action='store_true')
    parser.add_argument('--prepare', action='store_true', help='只准备环境和构建，不启动')
    parser.add_argument('--rebuild', action='store_true')
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    os.chdir(ROOT)
    LOCAL.mkdir(exist_ok=True)
    # One launcher per project; an active launcher owns the file lock until exit.
    lock = (LOCAL / 'launcher.lock').open('a+b')
    if os.name == 'nt':
        import msvcrt
        if (LOCAL / 'launcher.lock').stat().st_size == 0:
            lock.write(b'0')
            lock.flush()
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            try:
                port = json.loads((LOCAL / 'service.json').read_text())['port']
                if ready(port):
                    if not args.no_browser:
                        webbrowser.open(f'http://127.0.0.1:{port}/' + ('admin/' if args.admin else ''))
                    print('系统已运行。停止服务可双击“停止系统.bat”，或回到原启动窗口按 Ctrl+C。')
                    return
            except (OSError, ValueError, KeyError):
                pass
            print('已有启动窗口正在准备环境，请查看原窗口，稍后再打开网页。')
            return
    LOG = (LOCAL / 'startup.log').open('w', encoding='utf-8')
    say('鲜逛 / MarketPilot · 一键启动\n首次使用需要联网准备依赖，请保持窗口打开。')
    if sys.version_info < (3, 11):
        raise RuntimeError('需要 Python 3.11 以上版本，请安装后重新双击。')
    if not (ROOT / '.env').exists():
        shutil.copyfile(ROOT / '.env.example', ROOT / '.env')
    prepare_python()
    prepare_frontend(args.rebuild)
    if args.prepare:
        say('环境和双端网页准备完成，下次双击即可使用。')
        return
    port = choose_port()
    url = f'http://127.0.0.1:{port}'
    env = {**os.environ, 'PYTHONIOENCODING': 'utf-8', 'PYTHONUNBUFFERED': '1'}
    process = subprocess.Popen([str(VENV), '-m', 'uvicorn', 'app.main:app',
        '--app-dir', 'services/api', '--host', '127.0.0.1', '--port', str(port)],
        cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        encoding='utf-8', errors='replace')
    def output():
        for line in process.stdout:
            say(line.rstrip())
    pump = threading.Thread(target=output, daemon=True)
    pump.start()
    try:
        deadline = time.monotonic() + 60
        while not ready(port):
            if process.poll() is not None or time.monotonic() > deadline:
                raise RuntimeError('服务未能启动，请查看上方错误和 .local/startup.log。')
            time.sleep(.3)
        (LOCAL / 'service.json').write_text(json.dumps({'port': port}))
        say(f'\n顾客端：{url}/\n超市工作台：{url}/admin/\n保持此窗口打开；退出请按 Ctrl+C。')
        if not args.no_browser:
            webbrowser.open(url + ('/admin/' if args.admin else '/'))
        if process.wait():
            raise RuntimeError('服务异常退出，请查看 .local/startup.log。')
    except KeyboardInterrupt:
        say('\n正在停止服务…')
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        pump.join(timeout=2)
        (LOCAL / 'service.json').unlink(missing_ok=True)


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    try:
        main()
    except KeyboardInterrupt:
        print('\n已取消。重新双击可继续准备。')
    except Exception as error:
        say(f'\n启动未完成：{error}\n日志：{LOCAL / "startup.log"}')
        sys.exit(1)
