"""Runtime configuration manager with auto-reload.

Loads settings from `config/settings.json` and automatically reloads if the file changes.
"""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict

BASE_DIR = Path(__file__).resolve().parent
SETTINGS_PATH = BASE_DIR / "config" / "settings.json"


class SettingsError(RuntimeError):
    """Raised when settings cannot be loaded."""


class ConfigManager:
    def __init__(self, path: Path = SETTINGS_PATH, poll_interval: float = 1.0) -> None:
        self.path = path
        self.poll_interval = poll_interval
        self._lock = threading.Lock()
        self._settings: Dict[str, Any] = {}
        self._last_mtime: float = 0.0
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

        self._load_settings(initial=True)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._watch_loop, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def get_threshold(self) -> float:
        with self._lock:
            return float(self._settings.get("anomaly_threshold", 70))

    def get(self, key: str, default: Any = None) -> Any:
        with self._lock:
            return self._settings.get(key, default)

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._settings)

    def _watch_loop(self) -> None:
        while not self._stop.is_set():
            try:
                self._load_settings(initial=False)
            except Exception:
                # Never crash the watcher.
                pass
            time.sleep(self.poll_interval)

    def _load_settings(self, initial: bool) -> None:
        if not self.path.exists():
            if initial:
                raise SettingsError(f"Missing settings file: {self.path}")
            return

        mtime = self.path.stat().st_mtime
        if not initial and mtime <= self._last_mtime:
            return

        data = json.loads(self.path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise SettingsError("settings.json must contain a JSON object")

        with self._lock:
            self._settings = data
            self._last_mtime = mtime


config_manager = ConfigManager()
