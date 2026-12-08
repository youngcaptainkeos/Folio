"""Short-lived, user-initiated nearby transfer for explicitly selected decks."""
import base64
from datetime import datetime, timedelta, timezone
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading

from nearby_state import MAX_STUDY_BYTES, exchange_state, validate_state
from study import identifier
from updater import system_environment


METHODS = {"nearby_start", "nearby_receive", "nearby_status", "nearby_stop",
           "nearby_firewall_available", "nearby_allow_phone", "nearby_connection_help"}
LIFETIME = 300
DEFAULT_NEARBY_PORT = 38221
MAX_DECKS = 200
MAX_PDF = 250 * 1024 * 1024
MAX_STATE = MAX_STUDY_BYTES
NETWORKS = tuple(ipaddress.ip_network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def local_address(address):
    ip = ipaddress.IPv4Address(address)
    return ip.is_loopback or any(ip in network for network in NETWORKS)


def linux_ipv4_interfaces():
    if sys.platform != "linux":
        return []
    try:
        result = subprocess.run(["ip", "-j", "-4", "address", "show", "up", "scope", "global"],
                                capture_output=True, text=True, timeout=2, check=True,
                                env=system_environment())
        return json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return []


def linux_interface_addresses():
    """Return active IPv4 addresses on hardware interfaces and other interfaces."""
    physical, virtual = [], []
    for interface in linux_ipv4_interfaces():
        target = physical if Path("/sys/class/net", interface["ifname"], "device").exists() else virtual
        target.extend(info["local"] for info in interface.get("addr_info", [])
                      if info.get("family") == "inet" and "local" in info)
    return physical, virtual


def nearby_addresses():
    physical, virtual = linux_interface_addresses()
    addresses = list(physical)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            # UDP connect selects the local interface without transmitting a packet.
            probe.connect(("192.0.2.1", 9))
            addresses.append(probe.getsockname()[0])
    except OSError:
        pass
    try:
        addresses.extend(row[4][0] for row in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET))
    except OSError:
        pass
    addresses.extend(virtual)
    private = (address for address in addresses
               if local_address(address) and not address.startswith("127."))
    return list(dict.fromkeys(private))[:5]


def configured_port(saved_port=None):
    value = saved_port or os.environ.get("FOLIO_NEARBY_PORT")
    if not value:
        return DEFAULT_NEARBY_PORT
    try:
        port = int(value)
    except ValueError:
        port = 0
    if not 1024 <= port <= 65535:
        raise ValueError("Choose a Nearby port between 1024 and 65535.")
    return port


def phone_firewall_interface(phone):
    try:
        address = ipaddress.IPv4Address(phone)
    except (ValueError, TypeError) as error:
        raise ValueError("Enter the phone’s Wi-Fi IPv4 address.") from error
    if not any(address in network for network in NETWORKS):
        raise ValueError("Enter a private Wi-Fi address for your phone.")

    choices = []
    for interface in linux_ipv4_interfaces():
        name = interface["ifname"]
        if not re.fullmatch(r"[a-zA-Z0-9_.-]+", name) or name.startswith("-"):
            continue
        hardware = Path("/sys/class/net", name, "device").exists()
        for info in interface.get("addr_info", []):
            if info.get("family") != "inet" or "prefixlen" not in info or "local" not in info:
                continue
            subnet = ipaddress.IPv4Interface(f'{info["local"]}/{info["prefixlen"]}')
            if subnet.ip != address and address in subnet.network:
                choices.append((hardware, subnet.network.prefixlen, name, str(subnet.ip)))
    if not choices:
        raise ValueError("The phone’s address is outside the desktop’s local networks. Check both Wi-Fi connections.")
    _, _, interface, desktop = max(choices)
    return interface, str(address), desktop


def tls_identity(lifetime=LIFETIME):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Folio nearby")])
    now = datetime.now(timezone.utc)
    certificate = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
                   .public_key(key.public_key()).serial_number(x509.random_serial_number())
                   .not_valid_before(now - timedelta(minutes=10))
                   .not_valid_after(now + timedelta(seconds=lifetime + 120)).sign(key, hashes.SHA256()))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    with tempfile.TemporaryDirectory(prefix="folio-nearby-") as folder:
        chain = Path(folder) / "identity.pem"
        chain.write_bytes(certificate.public_bytes(serialization.Encoding.PEM) + key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        context.load_cert_chain(chain)
    return context, certificate.fingerprint(hashes.SHA256()).hex()


class NearbyServer(ThreadingHTTPServer):
    def process_request_thread(self, request, address):
        try:
            if not local_address(address[0]):
                request.close()
                return
            request.settimeout(25)
            connection = self.context.wrap_socket(request, server_side=True)
        except OSError:
            request.close()
            return
        super().process_request_thread(connection, address)


class NearbyHandler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def authorized(self):
        return (not self.server.session.closed and secrets.compare_digest(
            self.headers.get("Authorization", "").encode(), self.server.session.authorization))

    def send_json(self, value, status=200):
        data = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.authorized():
            self.send_error(403)
            return
        session = self.server.session
        if self.path == "/v1/hello":
            self.send_json(session.manifest)
            return
        deck = session.deck_for(self.path, "/v1/document") if isinstance(session, Session) else None
        if deck is None:
            self.send_error(404)
            return
        with deck.file.open("rb") as source:
            if not deck.unchanged():
                self.send_json({"error": "The PDF changed. Start a new pairing."}, 409)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(deck.info["size"]))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            session.send_pdf(deck, source, self.wfile)

    def do_POST(self):
        session = self.server.session
        if not self.authorized():
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if isinstance(session, ReceiveSession):
                if self.path != "/v1/upload":
                    self.send_error(404)
                    return
                self.send_json(session.upload(self.rfile, length))
                return
            deck = session.deck_for(self.path, "/v1/sync")
            if deck is None:
                self.send_error(404)
                return
            if not 0 < length <= MAX_STATE:
                raise ValueError("The study update is too large.")
            payload = self.rfile.read(length)
            self.send_json(session.finish_deck(deck, payload))
        except (ValueError, RecursionError) as error:
            self.send_json({"error": str(error)}, 400)
        except OSError:
            self.send_json({"error": "Folio couldn’t read or save the transferred PDF."}, 500)


class TransferDeck:
    def __init__(self, study, doc, scope, file, peer, title=None):
        self.doc, self.file = doc, file
        stat = file.stat()
        self.signature = (stat.st_size, stat.st_mtime_ns)
        if not 0 < stat.st_size <= MAX_PDF:
            raise ValueError("Nearby supports PDFs up to 250 MB per deck.")
        digest = hashlib.sha256()
        with file.open("rb") as stream:
            for chunk in iter(lambda: stream.read(64 * 1024), b""):
                digest.update(chunk)
        if not self.unchanged():
            raise ValueError("The PDF changed. Try again.")
        self.total = len(study.page_sizes(str(file)))
        if not self.total:
            raise ValueError("The PDF has no readable pages.")
        self.info = {"document": digest.hexdigest(), "name": title or file.name, "size": stat.st_size,
                     "peer": hashlib.sha256(f"{peer}\0{doc}\0{scope}".encode()).hexdigest()}
        self.result = None
        self.request_fingerprint = None
        self.sent = 0

    def unchanged(self):
        stat = self.file.stat()
        return (stat.st_size, stat.st_mtime_ns) == self.signature


class Pairing:
    def __init__(self, addresses, host, port, lifetime):
        self.lifetime = lifetime
        self.id = secrets.token_hex(16)
        secret = secrets.token_urlsafe(32)
        self.authorization = f"Bearer {secret}".encode()
        self.closed = False
        self.lock = threading.Lock()
        context, fingerprint = tls_identity(self.lifetime)
        try:
            self.server = NearbyServer((host, port), NearbyHandler)
        except OSError as error:
            if port:
                raise ValueError(f"Couldn’t listen on Nearby port {port}: {error.strerror}.") from error
            raise
        self.server.context = context
        self.server.session = self
        pairing = {"v": 1, "hosts": addresses, "port": self.server.server_port,
                   "fingerprint": fingerprint, "key": secret}
        self.code = "FOLIO1:" + base64.urlsafe_b64encode(json.dumps(pairing, separators=(",", ":")).encode()).decode()
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.timer = threading.Timer(self.lifetime, self.close)
        self.timer.daemon = True
        self.thread.start()
        self.timer.start()

    def close(self):
        with self.lock:
            if self.closed:
                return
            self.closed = True
        self.timer.cancel()
        self.server.shutdown()
        self.server.server_close()


class Session(Pairing):
    def __init__(self, study, doc, scope, file, mode, peer, addresses, host="0.0.0.0", port=0,
                 title=None, extras=(), deck_title=None):
        self.study, self.scope, self.mode = study, scope, mode
        self.decks = [TransferDeck(study, doc, scope, file, peer, deck_title)]
        self.decks.extend(TransferDeck(study, item, scope, source, peer, name) for item, source, name in extras)
        self.batch = len(self.decks) > 1
        self.started = False
        self.total_bytes = sum(deck.info["size"] for deck in self.decks)
        if len({deck.info["document"] for deck in self.decks}) != len(self.decks):
            raise ValueError("Two selected decks contain the same PDF. Select one copy.")
        lifetime = LIFETIME * 3 if self.batch else LIFETIME
        if self.batch:
            self.manifest = {"name": title or "Nearby decks", "mode": mode,
                             "decks": [deck.info for deck in self.decks]}
        else:
            self.manifest = {**self.decks[0].info, "mode": mode}
        super().__init__(addresses, host, port, lifetime)

    def deck_for(self, path, endpoint):
        if not self.batch:
            return self.decks[0] if path == endpoint else None
        prefix, _, number = path.rpartition("/")
        if prefix == endpoint and number.isascii() and number.isdigit() and len(number) < 4:
            index = int(number)
            if index < len(self.decks):
                return self.decks[index]
        return None

    def send_pdf(self, deck, source, output):
        sent = 0
        with self.lock:
            self.started = True
        while not self.closed:
            chunk = source.read(64 * 1024)
            if not chunk:
                break
            output.write(chunk)
            sent += len(chunk)
            with self.lock:
                # A retried download cannot count the same bytes twice.
                deck.sent = max(deck.sent, min(sent, deck.info["size"]))

    def finish_deck(self, deck, payload):
        incoming = json.loads(payload)
        if not isinstance(incoming, dict) or incoming.get("document") != deck.info["document"] or not deck.unchanged():
            raise ValueError("The PDF changed. Start a new pairing.")
        with self.lock:
            fingerprint = hashlib.sha256(payload).digest()
            if self.closed or (deck.result and deck.request_fingerprint != fingerprint):
                raise ValueError("This pairing has already been used. Start a new pairing.")
            if deck.result is None:
                state, conflicts = exchange_state(self.study, deck.doc, self.scope, deck.total,
                                                  incoming.get("state"), incoming.get("baseline"))
                deck.result = {"state": state, "conflicts": conflicts}
                self.started = True
                deck.sent = deck.info["size"]
                deck.request_fingerprint = fingerprint
            return deck.result

    def status(self):
        with self.lock:
            complete = all(deck.result is not None for deck in self.decks)
            result = None
            if self.batch and (complete or self.closed):
                result = {"decks": [{"doc": deck.doc, "conflicts": deck.result["conflicts"]}
                                    for deck in self.decks if deck.result], "complete": complete}
            if not self.batch and complete:
                result = {"synced": True, "conflicts": self.decks[0].result["conflicts"]}
            progress = {"direction": "send", "bytes": sum(deck.sent for deck in self.decks),
                        "total": self.total_bytes} if self.started else None
            return {"closed": self.closed, "result": result, "progress": progress}



def received_filename(name):
    if not isinstance(name, str):
        raise ValueError("Invalid PDF filename.")
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")
    if name.lower().endswith(".pdf"):
        name = name[:-4].rstrip(" .")
    name = name.encode("utf-8")[:140].decode("utf-8", "ignore") or "Received PDF"
    if re.fullmatch(r"CON|PRN|AUX|NUL|(?:COM|LPT)[1-9¹²³]", name.split(".")[0], re.IGNORECASE):
        name = "_" + name
    return name


def publish_received_pdf(temporary, folder, name, expected):
    expected_bytes = temporary.stat().st_size
    for number in range(1, 10000):
        suffix = "" if number == 1 else f" ({number})"
        candidate = folder / f"{name}{suffix}.pdf"
        try:
            os.link(temporary, candidate)
            return candidate, True
        except FileExistsError:
            if (not candidate.is_symlink() and candidate.is_file()
                    and candidate.stat().st_size == expected_bytes):
                with candidate.open("rb") as existing:
                    if hashlib.file_digest(existing, "sha256").hexdigest() == expected:
                        return candidate, False
        except OSError:
            # Filesystems such as exFAT may not support hard links.
            try:
                output = candidate.open("xb")
            except FileExistsError:
                continue
            try:
                with output, temporary.open("rb") as source:
                    shutil.copyfileobj(source, output, 64 * 1024)
            except OSError:
                candidate.unlink(missing_ok=True)
                raise
            return candidate, True
    raise ValueError("Too many files have that name. Choose another destination folder.")


class ReceiveSession(Pairing):
    def __init__(self, study, folder, peer, addresses, host="0.0.0.0", port=0):
        self.study, self.folder, self.peer = study, folder, peer
        self.manifest = {"mode": "upload", "name": folder.name or "Desktop"}
        self.result = None
        self.reply = None
        self.request_fingerprint = None
        self.upload_lock = threading.Lock()
        self.total_bytes = 0
        self.received_bytes = 0
        super().__init__(addresses, host, port, LIFETIME * 3)

    def status(self):
        with self.lock:
            progress = {"direction": "receive", "bytes": self.received_bytes,
                        "total": self.total_bytes} if self.total_bytes else None
            return {"closed": self.closed, "result": self.result, "progress": progress}

    def upload(self, source, length):
        if not 4 < length <= 4 + MAX_STATE + MAX_PDF:
            raise ValueError("Invalid PDF transfer size.")
        if not self.upload_lock.acquire(blocking=False):
            raise ValueError("This pairing is already receiving a PDF.")
        try:
            return self.receive_pdf(source, length)
        except Exception:
            with self.lock:
                if self.result is None:
                    self.total_bytes = 0
                    self.received_bytes = 0
            raise
        finally:
            self.upload_lock.release()

    def receive_pdf(self, source, length):
        header = source.read(4)
        metadata_size = int.from_bytes(header, "big")
        if len(header) != 4 or not 0 < metadata_size <= MAX_STATE or metadata_size >= length - 4:
            raise ValueError("Invalid PDF transfer header.")
        raw = source.read(metadata_size)
        info = json.loads(raw)
        size = length - 4 - metadata_size
        if (len(raw) != metadata_size or not isinstance(info, dict) or info.get("size") != size
                or not 0 < size <= MAX_PDF or not isinstance(info.get("document"), str)
                or not re.fullmatch("[0-9a-f]{64}", info["document"])):
            raise ValueError("Invalid PDF information.")
        expected = info["document"]
        name = received_filename(info.get("name"))
        fingerprint = hashlib.sha256(raw).digest()
        with self.lock:
            self.total_bytes = size
            self.received_bytes = 0
        with tempfile.TemporaryDirectory(prefix=".folio-nearby-", dir=self.folder) as work:
            temporary = Path(work) / "received.pdf"
            digest = hashlib.sha256()
            with temporary.open("wb") as output:
                remaining = size
                while remaining:
                    if self.closed:
                        raise ValueError("The receiving session ended.")
                    chunk = source.read(min(remaining, 64 * 1024))
                    if not chunk:
                        raise ValueError("The PDF transfer ended early.")
                    digest.update(chunk)
                    output.write(chunk)
                    remaining -= len(chunk)
                    with self.lock:
                        self.received_bytes = size - remaining
            if digest.hexdigest() != expected:
                raise ValueError("The PDF didn’t match the selected file.")
            try:
                total = len(self.study.page_sizes(str(temporary)))
            except (OSError, RuntimeError, subprocess.SubprocessError) as error:
                raise ValueError("The received file couldn’t be read as a PDF.") from error
            if not total:
                raise ValueError("The PDF has no readable pages.")
            incoming = validate_state(info.get("state"), total)
            with self.lock:
                if self.closed:
                    raise ValueError("The receiving session ended.")
                if self.reply is not None:
                    if self.request_fingerprint != fingerprint:
                        raise ValueError("Start a new pairing to send another PDF.")
                    return self.reply
                path, created = publish_received_pdf(temporary, self.folder, name, expected)
                scope = str(path)
                doc = identifier(path)
                peer = hashlib.sha256(f"{self.peer}\0{doc}\0{scope}".encode()).hexdigest()
                baseline = info.get("baseline") if peer == info.get("peer") else None
                try:
                    state, conflicts = exchange_state(self.study, doc, scope, total, incoming, baseline)
                except Exception:
                    if created:
                        path.unlink(missing_ok=True)
                    raise
                self.result = {"received": scope, "name": path.name, "position": state["position"],
                               "conflicts": conflicts}
                self.reply = {"state": state, "conflicts": conflicts, "peer": peer}
                self.request_fingerprint = fingerprint
                return self.reply


def pairing_qr(code):
    try:
        import qrcode
        from qrcode.image.svg import SvgPathImage
    except ImportError:
        encoder = shutil.which("qrencode")
        if encoder is None:
            return None
        try:
            svg = subprocess.run(
                [encoder, "-t", "SVG", "-l", "M", "-o", "-"],
                input=code.encode("ascii"), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                timeout=5, check=True,
            ).stdout
        except (OSError, subprocess.SubprocessError):
            return None
    else:
        qr = qrcode.make(code, image_factory=SvgPathImage)
        svg = qr.to_string()
    return "data:image/svg+xml;base64," + base64.b64encode(svg).decode("ascii")


class Nearby:
    def __init__(self, study):
        self.study = study
        self.lock = threading.Lock()
        self.session = None

    def nearby_start(self, doc, scope, mode, title=None):
        if mode != "sync" or not isinstance(scope, str):
            raise ValueError("Nearby transfers include notes and bookmarks.")
        docs = [doc] if isinstance(doc, str) else doc
        if (not isinstance(docs, list) or not 1 <= len(docs) <= MAX_DECKS
                or any(not isinstance(item, str) for item in docs) or len(set(docs)) != len(docs)
                or (title is not None and not isinstance(title, str))):
            raise ValueError(f"Select between 1 and {MAX_DECKS} different decks.")
        with self.study.lock:
            files = [self.study.documents.get(item) for item in docs]
        if any(file is None for file in files):
            raise ValueError("Open the decks before starting a Nearby transfer.")
        decks = [(item, self.study.pdf(item)[0], file.with_suffix(".pdf").name)
                 for item, file in zip(docs, files)]
        first, source, name = decks[0]
        return self.start_session(lambda peer, addresses, port: Session(
            self.study, first, scope, source, mode, peer, addresses, port=port,
            title=title, extras=decks[1:], deck_title=name))

    def nearby_receive(self, destination):
        if not isinstance(destination, str) or not destination:
            raise ValueError("Choose a folder for the received PDF.")
        folder = Path(destination).expanduser().resolve(strict=True)
        if not folder.is_dir():
            raise ValueError("Choose a folder for the received PDF.")
        return self.start_session(lambda peer, addresses, port: ReceiveSession(
            self.study, folder, peer, addresses, port=port))

    def start_session(self, prepare):
        addresses = nearby_addresses()
        if not addresses:
            raise ValueError("Connect both devices to the same Wi-Fi network or hotspot.")
        with self.lock:
            settings = self.study.settings()
            port = configured_port(settings.get("nearbyPort"))
            if self.session:
                self.session.close()
            peer = settings.get("nearby_device")
            if not peer:
                peer = secrets.token_hex(16)
                self.study.setting("nearby_device", peer)
            session = self.session = prepare(peer, addresses, port)
        return {"id": session.id, "code": session.code, "seconds": session.lifetime, "qr": pairing_qr(session.code),
                "addresses": addresses, "port": session.server.server_port}

    def nearby_status(self, session_id):
        session = self.session
        if session is None or session.id != session_id:
            return {"closed": True}
        return session.status()

    def nearby_connection_help(self):
        platform = {"win32": "windows", "darwin": "macos", "linux": "linux"}.get(sys.platform)
        return {"platform": platform, "port": configured_port(self.study.settings().get("nearbyPort")),
                "defaultPort": DEFAULT_NEARBY_PORT}

    def nearby_firewall_available(self):
        return bool(sys.platform == "linux" and shutil.which("ufw") and shutil.which("pkexec"))

    def nearby_allow_phone(self, phone, port=None):
        if not self.nearby_firewall_available():
            raise ValueError("Firewall setup requires UFW and a graphical PolicyKit prompt on Linux.")
        if not isinstance(phone, str):
            raise ValueError("Enter the phone’s Wi-Fi IPv4 address.")
        if port is None:
            port = configured_port(self.study.settings().get("nearbyPort"))
        if type(port) is not int or not 1024 <= port <= 65535:
            raise ValueError("Choose a Nearby port between 1024 and 65535.")
        interface, source, desktop = phone_firewall_interface(phone.strip())
        command = [shutil.which("pkexec"), "--disable-internal-agent", shutil.which("ufw"),
                   "allow", "in", "on", interface, "proto", "tcp", "from", source,
                   "to", desktop, "port", str(port), "comment", "Folio Nearby"]
        try:
            result = subprocess.run(command, capture_output=True, text=True, errors="replace",
                                    env=system_environment(), timeout=120)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise ValueError("The firewall permission could not be applied.") from error
        if result.returncode:
            details = (result.stderr or result.stdout).strip().splitlines()
            raise ValueError(details[-1][:250] if details else "The firewall permission was not applied.")
        self.study.setting("nearbyPort", port)
        self.study.setting("nearbyPhoneAddress", source)
        return {"port": port, "phone": source}

    def nearby_stop(self, session_id):
        with self.lock:
            if self.session and self.session.id == session_id:
                self.session.close()
