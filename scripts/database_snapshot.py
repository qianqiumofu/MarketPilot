"""SQLite online backup and restore-to-new-file utility; never overwrite data."""
import argparse
import sqlite3
from contextlib import closing
from pathlib import Path


def snapshot(source: Path, destination: Path) -> None:
    source = source.resolve(strict=True)
    destination = destination.resolve()
    if source == destination:
        raise ValueError('Source and destination must differ')
    destination.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive creation also prevents accidental replacement of existing backups.
    with destination.open('xb'):
        pass
    try:
        with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as src:
            with closing(sqlite3.connect(destination)) as dst:
                try:
                    src.backup(dst)
                    if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                        raise ValueError('Database integrity check failed')
                    tables = {r[0] for r in dst.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                    if not {'products', 'price_history'}.issubset(tables):
                        raise ValueError('Not a MarketPilot database')
                finally:
                    dst.close()
            src.close()
    except Exception:
        destination.unlink(missing_ok=True)
        raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['backup', 'restore'])
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path, help='Must not exist; restore into a new file')
    args = parser.parse_args()
    snapshot(args.source, args.destination)
    print(f'{args.action} complete: {args.destination.resolve()}')
