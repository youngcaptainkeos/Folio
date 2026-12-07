"""Short-lived, user-initiated nearby transfer for explicitly selected decks."""
import base64
from datetime import datetime, timedelta, timezone
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading

from nearby_state import exchange_state


METHODS = {"nearby_start", "nearby_status", "nearby_stop"}
LIFETIME = 300
MAX_DECKS = 200
MAX_PDF = 250 * 1024 * 1024
MAX_STATE = 4 * 1024 * 1024
NETWORKS = tuple(ipaddress.ip_network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def local_address(address):
    ip = ipaddress.IPv4Address(address)
    return ip.is_loopback or any(ip in network for network in NETWORKS)


def linux_interface_addresses():
    """Return active IPv4 addresses on hardware interfaces and other interfaces."""
    if sys.platform != "linux":
        return [], []
    try:
        result = subprocess.run(["ip", "-j", "-4", "address", "show", "up", "scope", "global"],
                                capture_output=True, text=True, timeout=2, check=True)
        interfaces = json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return [], []

    physical, virtual = [], []
    for interface in interfaces:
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
        return 0
    try:
        port = int(value)
    except ValueError:
        port = 0
    if not 1024 <= port <= 65535:
        raise ValueError("Choose a Nearby port between 1024 and 65535.")
    return port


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
        deck = session.deck_for(self.path, "/v1/document")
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
            shutil.copyfileobj(source, self.wfile, 64 * 1024)

    def do_POST(self):
        session = self.server.session
        if not self.authorized():
            self.send_error(403)
            return
        endpoint = "/v1/sync" if session.mode == "sync" else "/v1/received"
        deck = session.deck_for(self.path, endpoint)
        if deck is None:
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_STATE:
                raise ValueError("The study update is too large.")
            payload = self.rfile.read(length)
            self.send_json(session.finish_deck(deck, payload))
        except (ValueError, UnicodeError, RecursionError) as error:
            self.send_json({"error": str(error)}, 400)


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

    def unchanged(self):
        stat = self.file.stat()
        return (stat.st_size, stat.st_mtime_ns) == self.signature


class Session:
    def __init__(self, study, doc, scope, file, mode, peer, addresses, host="0.0.0.0", port=0,
                 title=None, extras=(), deck_title=None):
        self.study, self.scope, self.mode = study, scope, mode
        self.decks = [TransferDeck(study, doc, scope, file, peer, deck_title)]
        self.decks.extend(TransferDeck(study, item, scope, source, peer, name) for item, source, name in extras)
        self.batch = len(self.decks) > 1
        if mode == "sync" and len({deck.info["document"] for deck in self.decks}) != len(self.decks):
            raise ValueError("Two selected decks contain the same PDF. Use Send files, or select one copy for sync.")
        self.lifetime = LIFETIME * 3 if self.batch else LIFETIME
        if self.batch:
            self.manifest = {"name": title or "Nearby decks", "mode": mode,
                             "decks": [deck.info for deck in self.decks]}
        else:
            self.manifest = {**self.decks[0].info, "mode": mode}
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

    def deck_for(self, path, endpoint):
        if not self.batch:
            return self.decks[0] if path == endpoint else None
        prefix, _, number = path.rpartition("/")
        if prefix == endpoint and number.isascii() and number.isdigit() and len(number) < 4:
            index = int(number)
            if index < len(self.decks):
                return self.decks[index]
        return None

    def finish_deck(self, deck, payload):
        incoming = json.loads(payload)
        if not isinstance(incoming, dict) or incoming.get("document") != deck.info["document"] or not deck.unchanged():
            raise ValueError("The PDF changed. Start a new pairing.")
        with self.lock:
            fingerprint = hashlib.sha256(payload).digest()
            if self.closed or (deck.result and deck.request_fingerprint != fingerprint):
                raise ValueError("This pairing has already been used. Start a new pairing.")
            if deck.result is None:
                if self.mode == "sync":
                    state, conflicts = exchange_state(self.study, deck.doc, self.scope, deck.total,
                                                      incoming.get("state"), incoming.get("baseline"))
                    deck.result = {"state": state, "conflicts": conflicts}
                else:
                    deck.result = {"shared": True}
                deck.request_fingerprint = fingerprint
            return deck.result

    def status(self):
        with self.lock:
            complete = all(deck.result is not None for deck in self.decks)
            result = None
            if self.batch and (complete or self.closed):
                result = {"decks": [{"doc": deck.doc, **deck.result} for deck in self.decks if deck.result],
                          "complete": complete}
            if not self.batch:
                result = self.decks[0].result
            return {"closed": self.closed, "result": result}

    def close(self):
        with self.lock:
            if self.closed:
                return
            self.closed = True
        self.timer.cancel()
        self.server.shutdown()
        self.server.server_close()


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
        if mode not in ("sync", "file") or not isinstance(scope, str):
            raise ValueError("Choose a nearby transfer mode.")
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
            first, source, name = decks[0]
            self.session = Session(self.study, first, scope, source, mode, peer, addresses, port=port,
                                   title=title, extras=decks[1:], deck_title=name)
            session = self.session
        return {"id": session.id, "code": session.code, "seconds": session.lifetime, "qr": pairing_qr(session.code),
                "addresses": addresses, "port": session.server.server_port}

    def nearby_status(self, session_id):
        session = self.session
        if session is None or session.id != session_id:
            return {"closed": True}
        return session.status()

    def nearby_stop(self, session_id):
        with self.lock:
            if self.session and self.session.id == session_id:
                self.session.close()
