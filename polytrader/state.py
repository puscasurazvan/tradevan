"""Safe JSON state — atomic writes and a process-wide lock.

Every mutable state file (the paper portfolio, the watchlist, autopilot) is a
small JSON document that several threads read-modify-write: the Flask request
threads and the background autopilot loop. Two problems follow:

  * a plain ``write_text`` truncates then rewrites — a crash mid-write leaves a
    truncated file, and the loaders fall back to a *blank* document, silently
    wiping the user's portfolio;
  * two writers that ``load`` → mutate → ``save`` concurrently lose one update.

This module fixes both: ``write_json`` writes atomically (temp file + fsync +
``os.replace``), and ``state_lock`` is a single re-entrant lock every
read-modify-write sequence must hold. The documents are tiny and writes are
infrequent, so one global lock is simpler than per-file locks and just as safe.
"""
import json
import os
import threading
from pathlib import Path

_LOCK = threading.RLock()


def state_lock() -> threading.RLock:
    """The lock guarding every state file. Hold it across a whole
    load → mutate → save sequence:  ``with state.state_lock(): ...``"""
    return _LOCK


def read_json(path, default):
    """Read a JSON file. A missing file returns ``default``; a corrupt file is
    moved aside to ``<name>.corrupt`` (so it can be inspected, not silently
    lost) and ``default`` is returned."""
    path = Path(path)
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        return default
    except (json.JSONDecodeError, OSError, ValueError):
        try:
            path.replace(path.with_name(path.name + ".corrupt"))
        except OSError:
            pass
        return default


def write_json(path, data) -> None:
    """Atomically write ``data`` as JSON: write a sibling temp file, flush and
    fsync it, then ``os.replace`` it over the target. ``os.replace`` is atomic
    on the same filesystem, so a reader sees either the old or the new file —
    never a torn one — and a crash cannot truncate the live file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        try:
            tmp.unlink()
        except OSError:
            pass
