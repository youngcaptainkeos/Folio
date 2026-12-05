"""Check Folio's public releases and install the matching desktop package."""
import base64
from dataclasses import dataclass
import hashlib
import hmac
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import webbrowser

from folio_paths import study_directories


ROOT = Path(__file__).resolve().parent
RELEASES = "https://github.com/youngcaptainkeos/Folio/releases"
LATEST = "https://api.github.com/repos/youngcaptainkeos/Folio/releases/latest"
UPDATE_METHODS = {"check_update", "install_update", "open_releases"}
VERSION = re.compile(r"v?([0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6})")
MAX_SIZE = 2 * 1024**3


def version_key(value):
    match = VERSION.fullmatch(value) if isinstance(value, str) else None
    return tuple(map(int, match[1].split("."))) if match else None


@dataclass(frozen=True)
class Installation:
    kind: str
    version: str | None = None
    target: Path | None = None
    arch: str = ""
    reason: str = ""

    def asset_name(self, version):
        return {
            "windows": f"Folio_{version}_Windows_Setup.exe",
            "macos": f"Folio_{version}_macOS_{self.arch}.dmg",
            "appimage": f"Folio_{version}_Linux_x86_64.AppImage",
            "deb": f"folio-reader_{version}_all.deb",
        }.get(self.kind)


def detect_installation():
    try:
        version = (ROOT / "version.txt").read_text(encoding="ascii").strip()
    except (OSError, UnicodeError):
        version = ""
    if not version_key(version):
        return Installation("manual", reason="Source or older portable builds are updated from their original installation method.")
    executable = Path(sys.executable).resolve()
    if sys.platform == "win32" and getattr(sys, "frozen", False):
        if any(executable.parent.glob("unins*.exe")) and os.access(executable.parent, os.W_OK):
            return Installation("windows", version, executable)
    elif sys.platform == "darwin" and getattr(sys, "frozen", False):
        bundle = next((parent for parent in executable.parents if parent.suffix == ".app"), None)
        if bundle and os.access(bundle.parent, os.W_OK) and not str(bundle).startswith("/Volumes/"):
            arch = "arm64" if platform.machine() in {"arm64", "aarch64"} else "x86_64"
            return Installation("macos", version, bundle, arch)
    elif sys.platform.startswith("linux"):
        if appimage := os.environ.get("APPIMAGE"):
            target = Path(appimage).resolve()
            if target.is_file() and os.access(target.parent, os.W_OK):
                return Installation("appimage", version, target)
        elif ROOT == Path("/usr/lib/folio-reader") and shutil.which("apt-get"):
            if os.geteuid() == 0 or shutil.which("pkexec"):
                return Installation("deb", version)
            return Installation("manual", version, reason="Install the new Debian package with your package manager.")
    return Installation("manual", version, reason="This installation needs to be updated from GitHub Releases.")


class GitHubRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if (target.scheme != "https" or target.username or target.password or target.port not in (None, 443)
                or target.hostname not in {"github.com", "api.github.com", "release-assets.githubusercontent.com",
                                           "objects.githubusercontent.com"}):
            raise ValueError("GitHub redirected the download to an unexpected address.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def github_get(url, media_type):
    request = Request(url, headers={"Accept": media_type, "User-Agent": "Folio desktop updater"})
    return build_opener(GitHubRedirects()).open(request, timeout=30)


def release_details(data, installation):
    tag = data.get("tag_name", "")
    latest = version_key(tag)
    installed = version_key(installation.version or "")
    if not latest or not tag.startswith("v") or data.get("draft") is not False or data.get("prerelease") is not False:
        raise ValueError("GitHub did not return a stable Folio release.")
    version = tag[1:]
    result = {"current": installation.version, "latest": version, "available": bool(installed and latest > installed),
              "knownVersion": bool(installed), "notes": str(data.get("body") or "")[:24000],
              "canInstall": False, "reason": installation.reason}
    asset_name = installation.asset_name(version)
    if not result["available"] or not asset_name:
        return result, None
    expected_url = RELEASES + f"/download/{tag}/{asset_name}"
    for asset in data.get("assets", []):
        digest = re.fullmatch(r"sha256:([0-9a-fA-F]{64})", asset.get("digest") or "")
        size = asset.get("size")
        if (asset.get("name") == asset_name and asset.get("state") == "uploaded"
                and asset.get("browser_download_url") == expected_url and digest
                and type(size) is int and 0 < size <= MAX_SIZE):
            result.update(canInstall=True, bytes=size)
            return result, (asset_name, expected_url, digest[1].lower(), size)
    result["reason"] = "A verified installer for this platform hasn’t been published yet. Check again later."
    return result, None


def download_verified(asset, directory):
    name, url, digest, size = asset
    if shutil.disk_usage(directory).free < size:
        raise ValueError("There isn’t enough space to download the update.")
    path = directory / name
    sha = hashlib.sha256()
    written = 0
    deadline = time.monotonic() + 3600
    with github_get(url, "application/octet-stream") as response, path.open("xb") as output:
        for chunk in iter(lambda: response.read(1024 * 1024), b""):
            written += len(chunk)
            if written > size or time.monotonic() > deadline:
                raise ValueError("The download exceeded the expected size or took too long.")
            sha.update(chunk)
            output.write(chunk)
        output.flush()
        os.fsync(output.fileno())
    if written != size or not hmac.compare_digest(sha.hexdigest(), digest):
        raise ValueError("The installer failed verification. Folio hasn’t been updated.")
    return path


def system_environment():
    env = {key: value for key, value in os.environ.items() if not key.startswith("_PYI_")}
    env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    if getattr(sys, "frozen", False) and sys.platform.startswith("linux"):
        if "LD_LIBRARY_PATH_ORIG" in env:
            env["LD_LIBRARY_PATH"] = env.pop("LD_LIBRARY_PATH_ORIG")
        else:
            env.pop("LD_LIBRARY_PATH", None)
    return env


def install_appimage(target, asset):
    asset.chmod(0o755)
    asset.replace(target)


def run_system(args, timeout=900):
    result = subprocess.run(args, capture_output=True, text=True, errors="replace",
                            env=system_environment(), timeout=timeout)
    if result.returncode:
        details = (result.stderr or result.stdout).strip().splitlines()
        raise ValueError(details[-1][:250] if details else "The system installer could not complete the update.")


def install_deb(asset):
    apt = shutil.which("apt-get")
    prefix = [] if os.geteuid() == 0 else [shutil.which("pkexec")]
    if not apt or (prefix and not prefix[0]):
        raise ValueError("Open the Debian package with your package manager.")
    run_system([*prefix, apt, "install", "--yes", "--no-remove", "--", str(asset)])


WINDOWS_HELPER = r"""
$ErrorActionPreference = 'Stop'
try {
    Wait-Process -Id ([int]$env:FOLIO_UPDATE_PID) -Timeout 45 -ErrorAction SilentlyContinue
    if (Get-Process -Id ([int]$env:FOLIO_UPDATE_PID) -ErrorAction SilentlyContinue) {
        throw 'Close all Folio windows and try again.'
    }
    $directory = Split-Path -LiteralPath $env:FOLIO_UPDATE_TARGET
    $flags = '/SP- /SILENT /NORESTART /SUPPRESSMSGBOXES /DIR="' + $directory + '"'
    $setup = Start-Process -FilePath $env:FOLIO_UPDATE_ASSET -ArgumentList $flags -Wait -PassThru
    if ($setup.ExitCode -ne 0) { throw ('The installer returned exit code ' + $setup.ExitCode + '.') }
    Start-Process -FilePath $env:FOLIO_UPDATE_TARGET
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Folio update')
} finally {
    Remove-Item -LiteralPath $env:FOLIO_UPDATE_WORK -Recurse -Force -ErrorAction SilentlyContinue
}
"""

MAC_HELPER = r"""
notify() {
  /usr/bin/osascript -e 'display alert "Folio update could not finish" message "Reopen Folio and try again, or use the installer from GitHub Releases."' >/dev/null 2>&1
}
attempt=0
while kill -0 "$1" 2>/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 45 ]; then /bin/rm -rf -- "$3"; notify; exit 1; fi
  /bin/sleep 1
done
if /bin/mv -- "$2" "$3/Previous.app"; then
  if /bin/mv -- "$3/Folio.app" "$2"; then
    if /usr/bin/open -a "$2"; then /bin/rm -rf -- "$3"; exit 0; fi
    if ! /bin/mv -- "$2" "$3/Folio.app"; then
      /usr/bin/open "$3"
      notify
      exit 1
    fi
  fi
  if ! /bin/mv -- "$3/Previous.app" "$2"; then
    /usr/bin/open "$3"
    notify
    exit 1
  fi
fi
/bin/rm -rf -- "$3"
notify
exit 1
"""


def stage_macos(bundle, image, work):
    mount = work / "mounted"
    mount.mkdir()
    stage = Path(tempfile.mkdtemp(prefix=".folio-update-", dir=bundle.parent))
    try:
        run_system(["/usr/bin/hdiutil", "attach", str(image), "-nobrowse", "-readonly", "-mountpoint", str(mount)])
        try:
            source = mount / "Folio.app"
            with (source / "Contents/Info.plist").open("rb") as info:
                if plistlib.load(info).get("CFBundleIdentifier") != "io.folioreader.Folio":
                    raise ValueError("The disk image doesn’t contain the expected Folio app.")
            run_system(["/usr/bin/ditto", str(source), str(stage / "Folio.app")])
            run_system(["/usr/bin/codesign", "--verify", str(stage / "Folio.app")])
        finally:
            run_system(["/usr/bin/hdiutil", "detach", str(mount)])
        subprocess.Popen(["/bin/sh", "-c", MAC_HELPER, "folio-update", str(os.getpid()), str(bundle), str(stage)],
                         env=system_environment(), start_new_session=True, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        shutil.rmtree(stage, ignore_errors=True)
        raise


def launch_windows(executable, asset, work):
    from ctypes import windll

    env = system_environment()
    env.update(FOLIO_UPDATE_PID=str(os.getpid()), FOLIO_UPDATE_TARGET=str(executable),
               FOLIO_UPDATE_ASSET=str(asset), FOLIO_UPDATE_WORK=str(work))
    powershell = Path(env["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    encoded = base64.b64encode(WINDOWS_HELPER.encode("utf-16-le")).decode("ascii")
    # The system PowerShell and installer must use Windows' own DLL search path.
    windll.kernel32.SetDllDirectoryW(None)
    try:
        subprocess.Popen([str(powershell), "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
                         env=env, cwd=work.parent, creationflags=subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        windll.kernel32.SetDllDirectoryW(str(ROOT))


class Updater:
    def __init__(self, installation=None):
        self.installation = installation or detect_installation()
        self.lock = threading.Lock()
        self.asset = None
        self.offered_version = None

    def check_update(self, automatic=False):
        if automatic and not self.installation.version:
            return None
        try:
            with github_get(LATEST, "application/vnd.github+json") as response:
                payload = response.read(2 * 1024 * 1024 + 1)
            if len(payload) > 2 * 1024 * 1024:
                raise ValueError("GitHub’s release response was too large.")
            result, asset = release_details(json.loads(payload), self.installation)
        except (OSError, ValueError, URLError) as error:
            raise ValueError("Couldn’t check GitHub for updates. Try again later.") from error
        with self.lock:
            self.asset = asset
            self.offered_version = result["latest"] if asset else None
        return result

    def install_update(self, version):
        if not self.lock.acquire(blocking=False):
            raise ValueError("An update is already in progress.")
        work = None
        cleanup = True
        try:
            if not self.asset or version != self.offered_version:
                raise ValueError("The available update changed. Check for updates again.")
            kind, target = self.installation.kind, self.installation.target
            cache = target.parent if kind == "appimage" else study_directories()[1]
            cache.mkdir(parents=True, exist_ok=True)
            work = Path(tempfile.mkdtemp(prefix=".folio-update-", dir=cache))
            asset = download_verified(self.asset, work)
            if kind == "appimage":
                install_appimage(target, asset)
            elif kind == "deb":
                install_deb(asset)
            elif kind == "windows":
                launch_windows(target, asset, work)
                cleanup = False
            elif kind == "macos":
                stage_macos(target, asset, work)
            else:
                raise ValueError("Use GitHub Releases to update this installation.")
            self.asset = None
            return {"relaunch": kind in {"windows", "macos"}}
        finally:
            if work and cleanup:
                shutil.rmtree(work, ignore_errors=True)
            self.lock.release()

    def open_releases(self):
        return webbrowser.open(RELEASES)
