"""Install the portable edition in a project-local virtual environment."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent


def main():
    if sys.version_info < (3, 11):
        raise ValueError("Install Python 3.11 or newer. Python 3.12 is recommended.")
    environment = ROOT / ".venv"
    python = environment / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.is_file():
        venv.EnvBuilder(with_pip=True).create(environment)
    requirements = ROOT / "requirements.txt"
    digest = hashlib.sha256(requirements.read_bytes()).hexdigest()
    stamp = environment / "folio-dependencies"
    if not stamp.is_file() or stamp.read_text() != digest:
        print("Installing Folio’s desktop and PDF dependencies. This can take a few minutes.", flush=True)
        subprocess.run([str(python), "-m", "pip", "install", "--only-binary=:all:", "-r", str(requirements)], check=True)
        stamp.write_text(digest)
    return subprocess.call([str(python), "-B", str(ROOT / "qt_desktop.py"), *sys.argv[1:]])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Folio setup failed: {error}", file=sys.stderr)
        sys.exit(1)
