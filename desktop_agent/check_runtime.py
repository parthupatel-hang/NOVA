"""Check NOVA Desktop Agent runtime imports without PowerShell -c quoting."""
from __future__ import annotations

import importlib
import sys

REQUIRED_MODULES = (
    "fastapi",
    "uvicorn",
    "mss",
    "pyautogui",
    "pygetwindow",
)


def main() -> int:
    failures: list[str] = []
    for module_name in REQUIRED_MODULES:
        try:
            importlib.import_module(module_name)
        except Exception as exc:
            failures.append(f"{module_name}: {type(exc).__name__}: {exc}")

    if failures:
        print("Desktop Agent dependency check failed:", file=sys.stderr)
        for failure in failures:
            print(f"  - {failure}", file=sys.stderr)
        return 1

    print("Desktop Agent dependencies are ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
