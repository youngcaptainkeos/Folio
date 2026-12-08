import base64
import hashlib
import http.client
from io import BytesIO
import json
from pathlib import Path
import ssl
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import study
from nearby import Nearby, ReceiveSession, Session, configured_port, nearby_addresses
from nearby_state import EMPTY_STATE


class NearbyAddressTest(unittest.TestCase):
    def test_nearby_port_can_be_configured_for_a_firewall_rule(self):
        with patch.dict("os.environ", {"FOLIO_NEARBY_PORT": ""}):
            self.assertEqual(configured_port(), 38221)
        with patch.dict("os.environ", {"FOLIO_NEARBY_PORT": "38221"}):
            self.assertEqual(configured_port(), 38221)
            self.assertEqual(configured_port(43571), 43571)
        for value in ("invalid", "1", "65536"):
            with self.subTest(value=value), patch.dict("os.environ", {"FOLIO_NEARBY_PORT": value}):
                with self.assertRaisesRegex(ValueError, "Nearby port"):
                    configured_port()

    def test_linux_uses_lan_address_even_when_vpn_has_default_route(self):
        interfaces = [
            {"ifname": "tun0", "addr_info": [{"family": "inet", "local": "10.8.0.4"}]},
            {"ifname": "wlo1", "addr_info": [{"family": "inet", "local": "192.168.1.11"}]},
            {"ifname": "eno1", "addr_info": [{"family": "inet", "local": "192.168.2.11"}]},
        ]
        with patch("nearby.sys.platform", "linux"), patch("nearby.subprocess.run") as run, \
                patch("nearby.Path.exists", side_effect=[False, True, True]), \
                patch("nearby.socket.socket") as socket, patch("nearby.socket.getaddrinfo", return_value=[]):
            run.return_value.stdout = json.dumps(interfaces)
            socket.return_value.__enter__.return_value.getsockname.return_value = ("10.8.0.4", 0)
            self.assertEqual(nearby_addresses(), ["192.168.1.11", "192.168.2.11", "10.8.0.4"])

    def test_falls_back_to_default_route_when_ip_is_unavailable(self):
        with patch("nearby.sys.platform", "linux"), \
                patch("nearby.subprocess.run", side_effect=subprocess.TimeoutExpired("ip", 2)), \
                patch("nearby.socket.socket") as socket, patch("nearby.socket.getaddrinfo", return_value=[]):
            socket.return_value.__enter__.return_value.getsockname.return_value = ("192.168.1.11", 0)
            self.assertEqual(nearby_addresses(), ["192.168.1.11"])


    def test_firewall_rule_is_limited_to_one_phone_on_its_lan_interface(self):
        from unittest.mock import Mock
        network = [{"ifname": "wlo1", "addr_info": [
            {"family": "inet", "local": "192.168.1.101", "prefixlen": 24}]}]
        settings = Mock()
        with patch("nearby.sys.platform", "linux"), \
                patch("nearby.shutil.which", side_effect=lambda arg: "/usr/bin/" + arg), \
                patch("nearby.linux_ipv4_interfaces", return_value=network), \
                patch("nearby.subprocess.run", return_value=subprocess.CompletedProcess([], 0)) as execute:
            nearby = Nearby(settings)
            self.assertEqual(nearby.nearby_allow_phone("192.168.1.17", 38221),
                             {"port": 38221, "phone": "192.168.1.17"})
            self.assertEqual(execute.call_args.args[0],
                             ["/usr/bin/pkexec", "--disable-internal-agent", "/usr/bin/ufw",
                              "allow", "in", "on", "wlo1", "proto", "tcp",
                              "from", "192.168.1.17", "to", "192.168.1.101", "port", "38221",
                              "comment", "Folio Nearby"])
            settings.setting.assert_any_call("nearbyPort", 38221)
            with self.assertRaisesRegex(ValueError, "outside"):
                nearby.nearby_allow_phone("192.168.2.17", 38221)
            with self.assertRaisesRegex(ValueError, "port"):
                nearby.nearby_allow_phone("192.168.1.17", 22)
            self.assertEqual(execute.call_count, 1)


class NearbyTransportTest(unittest.TestCase):
    def test_one_pairing_routes_and_completes_selected_decks(self):
        from types import SimpleNamespace
        with patch("nearby.tls_identity", return_value=(None, "a" * 64)), \
                patch("nearby.NearbyServer") as server, patch("nearby.threading.Thread"), patch("nearby.threading.Timer"), \
                patch("nearby.exchange_state", return_value=(EMPTY_STATE, 0)) as exchange:
            server.return_value.server_port = 38221
            folder = Path(__file__).resolve().parents[1] / "ui"
            service = SimpleNamespace(page_sizes=lambda _: [(400, 300)])
            session = Session(service, "first", "scope", folder / "demo-01.pdf", "sync", "peer",
                              ["127.0.0.1"], title="Study tab", extras=[("second", folder / "demo-02.pdf", "Second.pdf")])
            self.assertEqual(session.manifest["name"], "Study tab")
            self.assertEqual([item["name"] for item in session.manifest["decks"]], ["demo-01.pdf", "Second.pdf"])
            self.assertIsNone(session.deck_for("/v1/document", "/v1/document"))
            self.assertIsNone(session.deck_for("/v1/document/2", "/v1/document"))
            for index, doc in enumerate(("first", "second")):
                deck = session.deck_for(f"/v1/document/{index}", "/v1/document")
                self.assertEqual(deck.doc, doc)
                payload = json.dumps({"document": deck.info["document"], "state": EMPTY_STATE}).encode()
                self.assertEqual(session.finish_deck(deck, payload), {"state": EMPTY_STATE, "conflicts": 0})
                self.assertEqual(session.finish_deck(deck, payload), {"state": EMPTY_STATE, "conflicts": 0})
                if index == 0:
                    self.assertIsNone(session.status()["result"])
            progress = session.status()["progress"]
            self.assertEqual(progress["bytes"], progress["total"])
            self.assertEqual(progress["direction"], "send")
            self.assertEqual(session.status()["result"], {
                "decks": [{"doc": doc, "conflicts": 0} for doc in ("first", "second")],
                "complete": True,
            })
            self.assertEqual(exchange.call_count, 2)

    def test_batch_sync_rejects_identical_pdf_copies(self):
        from types import SimpleNamespace
        file = Path(__file__).resolve().parents[1] / "ui/demo-01.pdf"
        service = SimpleNamespace(page_sizes=lambda _: [(400, 300)])
        with self.assertRaisesRegex(ValueError, "same PDF"):
            Session(service, "first", "scope", file, "sync", "peer", ["127.0.0.1"],
                    extras=[("second", file, "Second.pdf")])

    def test_phone_upload_saves_annotations_and_preserves_existing_files(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(study, "STATE", Path(folder)), \
                patch("nearby.tls_identity", return_value=(None, "a" * 64)), \
                patch("nearby.NearbyServer") as server, patch("nearby.threading.Thread"), patch("nearby.threading.Timer"):
            server.return_value.server_port = 38221
            target = Path(folder).resolve() / "received"
            target.mkdir()
            existing = target / "Lecture.pdf"
            existing.write_bytes(b"original file")
            service = study.Study()
            service.page_sizes = lambda _: [(400, 300), (400, 300)]
            original_doc = "another-deck"
            service.note(original_doc, {"id": "phone-note", "page": 1, "body": "Independent notes"})
            pdf = (Path(__file__).resolve().parents[1] / "ui/demo-01.pdf").read_bytes()
            study_data = {**EMPTY_STATE, "position": 2, "read": [2], "bookmarks": {"2": ["Lecture", "Revision"]},
                          "notes": {"phone-note": {"id": "phone-note", "page": 2, "body": "Review"}}}

            def upload(pairing, **updates):
                metadata = json.dumps({"document": hashlib.sha256(pdf).hexdigest(), "name": "Lecture.pdf",
                                       "size": len(pdf), "state": study_data, **updates}).encode()
                body = len(metadata).to_bytes(4, "big") + metadata + pdf
                return pairing.upload(BytesIO(body), len(body))

            session = ReceiveSession(service, target, "desktop", ["127.0.0.1"], port=38221)
            with self.assertRaisesRegex(ValueError, "match"):
                upload(session, document="f" * 64)
            self.assertEqual(list(target.iterdir()), [existing])
            reply = upload(session)
            self.assertEqual(reply, upload(session))
            self.assertEqual(session.status()["progress"], {"direction": "receive", "bytes": len(pdf), "total": len(pdf)})
            sent = target / "Lecture (2).pdf"
            self.assertEqual(existing.read_bytes(), b"original file")
            self.assertEqual(sent.read_bytes(), pdf)
            self.assertEqual(reply["state"]["bookmarks"], study_data["bookmarks"])
            self.assertEqual(reply["state"]["notes"]["phone-note"]["body"], "Review")
            self.assertEqual(session.status()["result"]["received"], str(sent))
            received = service.collection(sent, "file")["docs"][0]
            self.assertEqual(received["bookmarks"], {2: "Lecture"})
            other_note = service.collection_notes([original_doc])[original_doc][0]
            self.assertEqual(other_note["body"], "Independent notes")

            second = ReceiveSession(service, target, "desktop", ["127.0.0.1"], port=38221)
            changed = {**reply["state"], "notes": {"phone-note": {
                **reply["state"]["notes"]["phone-note"], "body": "Review again"}}}
            upload(second, state=changed, baseline=reply["state"], peer=reply["peer"])
            self.assertEqual(list(sorted(target.iterdir())), sorted([existing, sent]))
            self.assertEqual([note["body"] for note in service.collection_notes([received["id"]])[received["id"]]],
                             ["Review again"])

    def test_pinned_pdf_and_repeatable_two_way_sync(self):
        try:
            import cryptography  # noqa: F401
        except ImportError:
            self.skipTest("Desktop build has no TLS identity dependency")
        with tempfile.TemporaryDirectory() as folder, patch.object(study, "STATE", Path(folder)):
            service = study.Study()
            service.page_sizes = lambda _: [(400, 300), (400, 300)]
            file = Path(__file__).resolve().parents[1] / "ui/demo-01.pdf"
            group = service.collection(file, "file")
            doc = group["docs"][0]["id"]
            scope = group["scope"]
            service.bookmark(doc, 1, "Desktop")
            service.progress(doc, 1, 250, True, scope)
            session = Session(service, doc, scope, file, "sync", "peer", ["127.0.0.1"], host="127.0.0.1")
            try:
                pairing = json.loads(base64.urlsafe_b64decode(session.code.split(":")[1]))

                def request(method, path, payload=None, authorized=True):
                    connection = http.client.HTTPSConnection("127.0.0.1", pairing["port"],
                        timeout=5, context=ssl._create_unverified_context())
                    try:
                        connection.connect()
                        peer = connection.sock.getpeercert(binary_form=True)
                        self.assertEqual(hashlib.sha256(peer).hexdigest(), pairing["fingerprint"])
                        headers = {"Authorization": "Bearer " + pairing["key"]} if authorized else {}
                        connection.request(method, path, payload, headers)
                        response = connection.getresponse()
                        return response.status, response.read()
                    finally:
                        connection.close()

                self.assertEqual(request("GET", "/v1/hello", authorized=False)[0], 403)
                status, data = request("GET", "/v1/document")
                self.assertEqual(status, 200)
                self.assertEqual(data, file.read_bytes())
                payload = json.dumps({"document": session.manifest["document"], "state": {
                    **EMPTY_STATE, "position": 2, "read": [2],
                    "notes": {"phone-note": {"id": "phone-note", "page": 2, "body": "Study on the train"}}}})
                status, data = request("POST", "/v1/sync", payload)
                self.assertEqual(status, 200)
                self.assertEqual(request("POST", "/v1/sync", payload), (status, data))
                self.assertEqual(json.loads(data)["state"]["read"], [1, 2])
                self.assertEqual(service.reading_status(scope, [(doc, 2)])[doc]["pages"][1], [250, True])
                self.assertEqual(service.collection_notes([doc])[doc][0]["body"], "Study on the train")
            finally:
                session.close()
