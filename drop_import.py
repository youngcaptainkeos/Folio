"""Stream locally dropped study files into persistent, deduplicated imports."""
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from study import STATE, SUPPORTED

MANIFEST_LIMIT = 512 * 1024
CHUNK_SIZE = 1024 * 1024


def import_name(name):
    if (not isinstance(name, str) or not name or name in {".", ".."}
            or any(char in name for char in "/\\\0")
            or (os.name == "nt" and (":" in name or name.endswith((" ", ".")) or Path(name).is_reserved()))):
        raise ValueError("The drop contains an invalid file or folder name.")
    return name


def import_drop(stream, length):
    if length <= 0:
        raise ValueError("Nothing was dropped.")
    manifest = stream.readline(min(length, MANIFEST_LIMIT + 1))
    if len(manifest) > MANIFEST_LIMIT or not manifest.endswith(b"\n"):
        raise ValueError("The dropped folder contains too many files.")
    data = json.loads(manifest)
    kind = data["kind"]
    name = import_name(data["name"])
    files = [(import_name(entry["name"]), entry["size"]) for entry in data["files"]]
    names = [filename for filename, _ in files]
    if (kind not in {"file", "folder"} or not files or (kind == "file" and names != [name])
            or len(set(names)) != len(names)
            or any(Path(filename).suffix.lower() not in SUPPORTED or type(size) is not int or size < 0
                   for filename, size in files)):
        raise ValueError("Drop one PDF, PowerPoint, or folder containing study documents.")
    if sum(size for _, size in files) != length - len(manifest):
        raise ValueError("The dropped files couldn’t be read completely.")

    root = STATE / "imports"
    root.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256(manifest)
    with TemporaryDirectory(prefix=".incoming-", dir=root) as temporary:
        staging = Path(temporary) / "selection"
        staging.mkdir()
        destination = staging / name if kind == "folder" else staging
        destination.mkdir(exist_ok=True)
        for filename, remaining in files:
            with (destination / filename).open("xb") as output:
                while remaining:
                    chunk = stream.read(min(remaining, CHUNK_SIZE))
                    if not chunk:
                        raise ValueError("The dropped files couldn’t be read completely.")
                    remaining -= len(chunk)
                    digest.update(chunk)
                    output.write(chunk)
        published = root / digest.hexdigest()
        try:
            staging.rename(published)
        except OSError:
            if not published.is_dir():
                raise
    return {"path": str(published / name), "kind": kind}
