"""Short-lived, user-initiated nearby transfer for one explicitly selected PDF."""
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


def tls_identity():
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
                   .not_valid_after(now + timedelta(seconds=LIFETIME + 120)).sign(key, hashes.SHA256()))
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
        elif self.path == "/v1/document":
            with session.file.open("rb") as source:
                if not session.unchanged():
                    self.send_json({"error": "The PDF changed. Start a new pairing."}, 409)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "application/pdf")
                self.send_header("Content-Length", str(session.manifest["size"]))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                shutil.copyfileobj(source, self.wfile, 64 * 1024)
        else:
            self.send_error(404)

    def do_POST(self):
        session = self.server.session
        if not self.authorized():
            self.send_error(403)
            return
        expected_path = "/v1/sync" if session.manifest["mode"] == "sync" else "/v1/received"
        if self.path != expected_path:
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_STATE:
                raise ValueError("The study update is too large.")
            payload = self.rfile.read(length)
            incoming = json.loads(payload)
            if not isinstance(incoming, dict) or incoming.get("document") != session.manifest["document"] or not session.unchanged():
                raise ValueError("The PDF changed. Start a new pairing.")
            if expected_path == "/v1/received":
                session.update({"shared": True})
                self.send_json(session.result)
                return
            with session.lock:
                fingerprint = hashlib.sha256(payload).digest()
                if session.closed or (session.result and session.request_fingerprint != fingerprint):
                    raise ValueError("This pairing has already been used. Start a new pairing.")
                if session.result is None:
                    state, conflicts = exchange_state(session.study, session.doc, session.scope, session.total,
                                                      incoming.get("state"), incoming.get("baseline"))
                    session.result = {"state": state, "conflicts": conflicts}
                    session.request_fingerprint = fingerprint
            self.send_json(session.result)
        except (ValueError, UnicodeError, RecursionError) as error:
            self.send_json({"error": str(error)}, 400)


class Session:
    def __init__(self, study, doc, scope, file, mode, peer, addresses, host="0.0.0.0", port=0):
        self.study, self.doc, self.scope, self.file = study, doc, scope, file
        self.signature = (file.stat().st_size, file.stat().st_mtime_ns)
        if not 0 < self.signature[0] <= MAX_PDF:
            raise ValueError("Nearby transfer supports PDFs up to 250 MB.")
        digest = hashlib.sha256()
        with file.open("rb") as stream:
            for chunk in iter(lambda: stream.read(64 * 1024), b""):
                digest.update(chunk)
        if not self.unchanged():
            raise ValueError("The PDF changed. Try again.")
        self.total = len(study.page_sizes(str(file)))
        if not self.total:
            raise ValueError("The PDF has no readable pages.")
        self.manifest = {"document": digest.hexdigest(), "name": file.name, "size": self.signature[0], "mode": mode,
                         "peer": hashlib.sha256(f"{peer}\0{doc}\0{scope}".encode()).hexdigest()}
        self.id = secrets.token_hex(16)
        secret = secrets.token_urlsafe(32)
        self.authorization = f"Bearer {secret}".encode()
        self.result = None
        self.request_fingerprint = None
        self.closed = False
        self.lock = threading.Lock()
        context, fingerprint = tls_identity()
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
        self.timer = threading.Timer(LIFETIME, self.close)
        self.timer.daemon = True
        self.thread.start()
        self.timer.start()

    def unchanged(self):
        stat = self.file.stat()
        return (stat.st_size, stat.st_mtime_ns) == self.signature

    def update(self, result):
        with self.lock:
            self.result = result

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

    def nearby_start(self, doc, scope, mode):
        if mode not in ("sync", "file") or not isinstance(scope, str):
            raise ValueError("Choose a nearby transfer mode.")
        with self.study.lock:
            file = self.study.documents.get(doc)
        if file is None or file.suffix.lower() != ".pdf":
            raise ValueError("Open a PDF to start a nearby transfer.")
        addresses = nearby_addresses()
        if not addresses:
            raise ValueError("Connect both devices to the same Wi-Fi network or hotspot.")
        settings = self.study.settings()
        port = configured_port(settings.get("nearbyPort"))
        with self.lock:
            if self.session:
                self.session.close()
            peer = settings.get("nearby_device")
            if not peer:
                peer = secrets.token_hex(16)
                self.study.setting("nearby_device", peer)
            self.session = Session(self.study, doc, scope, file, mode, peer, addresses, port=port)
            session = self.session
        return {"id": session.id, "code": session.code, "seconds": LIFETIME, "qr": pairing_qr(session.code),
                "addresses": addresses, "port": session.server.server_port}

    def nearby_status(self, session_id):
        session = self.session
        if session is None or session.id != session_id:
            return {"closed": True}
        with session.lock:
            return {"closed": session.closed, "result": session.result}

    def nearby_stop(self, session_id):
        with self.lock:
            if self.session and self.session.id == session_id:
                self.session.close()
