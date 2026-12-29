"""Check NOVA backend runtime imports without PowerShell -c quoting."""
from __future__ import annotations

import importlib
import sys
from importlib.metadata import PackageNotFoundError, version

REQUIRED_MODULES = (
    "fastapi",
    "uvicorn",
    "sqlalchemy",
    "psycopg",
    "pydantic_settings",
    "jwt",
    "pwdlib",
    "edge_tts",
    "google.genai",
)


def main() -> int:
    failures: list[str] = []

    for module_name in REQUIRED_MODULES:
        try:
            importlib.import_module(module_name)
        except Exception as exc:  # Report the exact missing/broken runtime dependency.
            failures.append(f"{module_name}: {type(exc).__name__}: {exc}")

    try:
        installed = version("google-genai")
        parts = installed.split(".")
        major, minor = int(parts[0]), int(parts[1])
        if not ((major, minor) >= (2, 8) and (major, minor) < (2, 34)):
            failures.append(
                f"google-genai version {installed} is outside the supported range >=2.8,<2.34"
            )
    except (PackageNotFoundError, ValueError, IndexError) as exc:
        failures.append(f"google-genai package version: {type(exc).__name__}: {exc}")

    if failures:
        print("Backend dependency check failed:", file=sys.stderr)
        for failure in failures:
            print(f"  - {failure}", file=sys.stderr)
        return 1

    print("Backend dependencies are ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
