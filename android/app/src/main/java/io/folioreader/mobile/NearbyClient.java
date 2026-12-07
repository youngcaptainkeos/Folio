package io.folioreader.mobile;

import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

final class NearbyClient {
    private static final int MAX_STATE = 16 * 1024 * 1024;
    private final List<String> hosts = new ArrayList<>();
    private final int port;
    private final String key;
    private final SSLContext tls;
    private String selectedHost;
    private JSONObject manifest;

    NearbyClient(String code) throws Exception {
        if (!code.startsWith("FOLIO1:") || code.length() > 2048)
            throw new IOException("Scan or paste a Folio pairing code.");
        String decoded = new String(Base64.decode(code.substring(7), Base64.URL_SAFE), StandardCharsets.UTF_8);
        JSONObject info = new JSONObject(decoded);
        port = info.getInt("port");
        key = info.getString("key");
        String fingerprint = info.getString("fingerprint");
        if (info.optInt("v") != 1 || port < 1 || port > 65535 || !key.matches("[A-Za-z0-9_-]{43}") ||
                !fingerprint.matches("[0-9a-f]{64}")) throw new IOException("Invalid Folio pairing code.");
        JSONArray addresses = info.getJSONArray("hosts");
        if (addresses.length() == 0 || addresses.length() > 5) throw new IOException("Invalid pairing address.");
        for (int index = 0; index < addresses.length(); index++) hosts.add(privateAddress(addresses.getString(index)));
        tls = SSLContext.getInstance("TLS");
        tls.init(null, new TrustManager[]{new X509TrustManager() {
            @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                try {
                    if (chain.length == 0) throw new CertificateException("Folio couldn't identify the desktop.");
                    chain[0].checkValidity();
                    String actual = StudyLibrary.hex(MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded()));
                    if (!actual.equals(fingerprint)) throw new CertificateException("The desktop identity doesn't match the pairing code.");
                } catch (java.security.NoSuchAlgorithmException error) {
                    throw new CertificateException(error);
                }
            }

            @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException {
                throw new CertificateException("Folio only connects to the paired desktop.");
            }

            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        }}, null);
    }

    private static String privateAddress(String address) throws IOException {
        if (!address.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) throw new IOException("Invalid pairing address.");
        String[] components = address.split("\\.");
        int[] octets = new int[4];
        for (int index = 0; index < octets.length; index++) {
            octets[index] = Integer.parseInt(components[index]);
            if (octets[index] > 255 || !components[index].equals(String.valueOf(octets[index])))
                throw new IOException("Invalid pairing address.");
        }
        if (octets[0] == 10 || (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31) ||
                (octets[0] == 192 && octets[1] == 168)) return address;
        throw new IOException("Nearby sync needs a private network address.");
    }

    JSONObject preview() throws Exception {
        IOException failed = null;
        SSLException tlsFailure = null;
        for (String host : hosts) {
            selectedHost = host;
            try {
                manifest = json("/v1/hello", null);
                break;
            } catch (PairingRejected error) {
                throw error;
            } catch (SSLException error) {
                tlsFailure = error;
            } catch (IOException error) {
                failed = error;
            }
        }
        if (manifest == null) {
            if (tlsFailure != null) throw new IOException(
                    "The desktop answered, but Folio couldn’t verify its connection. Check both devices’ dates and times and generate a fresh QR code.",
                    tlsFailure);
            throw new IOException("Couldn’t connect to the desktop on port " + port + " at "
                    + String.join(", ", hosts)
                    + ". On Linux, open Nearby → Connection settings and allow this phone through UFW. Both devices must be on the same Wi-Fi or hotspot.",
                    failed);
        }
        String mode = manifest.getString("mode");
        if ("upload".equals(mode)) return manifest;
        if (!"sync".equals(mode)) throw new IOException("Generate a Nearby code that includes notes and bookmarks.");
        JSONArray decks = manifest.optJSONArray("decks");
        if (decks == null) {
            validateDeck(manifest);
        } else {
            if (decks.length() < 2 || decks.length() > 200) throw new IOException("Invalid deck selection.");
            for (int index = 0; index < decks.length(); index++) validateDeck(decks.getJSONObject(index));
        }
        return manifest;
    }

    private static void validateDeck(JSONObject deck) throws Exception {
        if (!deck.getString("document").matches("[0-9a-f]{64}") || !deck.getString("peer").matches("[0-9a-f]{64}") ||
                deck.getLong("size") <= 0 || deck.getLong("size") > StudyLibrary.MAX_PDF_BYTES) {
            throw new IOException("Invalid PDF information.");
        }
    }

    static final class Received {
        final List<StudyLibrary.Document> documents;
        final String title;
        final int conflicts;

        Received(List<StudyLibrary.Document> documents, String title, int conflicts) {
            this.documents = documents;
            this.title = title;
            this.conflicts = conflicts;
        }
    }

    Received receive(StudyLibrary library) throws Exception {
        JSONArray batch = manifest.optJSONArray("decks");
        java.util.Map<String, StudyLibrary.Document> documents = new java.util.LinkedHashMap<>();
        int conflicts = 0;
        for (int index = 0; index < (batch == null ? 1 : batch.length()); index++) {
            JSONObject deck = batch == null ? manifest : batch.getJSONObject(index);
            String suffix = batch == null ? "" : "/" + index;
            String id = deck.getString("document");
            StudyLibrary.Document document = library.load(id);
            if (document == null) {
                HttpsURLConnection connection = connect("/v1/document" + suffix);
                try (InputStream stream = connection.getInputStream()) {
                    document = library.receive(stream, deck.getString("name"), id, deck.getLong("size"));
                } finally {
                    connection.disconnect();
                }
            }
            String peer = deck.getString("peer");
            JSONObject baseline = document.baseline;
            JSONObject payload = new JSONObject().put("document", id).put("state", document.state);
            if (baseline != null && peer.equals(baseline.optString("peer"))) {
                payload.put("baseline", baseline.getJSONObject("state"));
            }
            JSONObject result = json("/v1/sync" + suffix, payload);
            JSONObject state = result.getJSONObject("state");
            document = new StudyLibrary.Document(id, document.title, state,
                    new JSONObject().put("peer", peer).put("state", new JSONObject(state.toString())));
            library.save(document);
            conflicts += result.optInt("conflicts");
            documents.put(id, document);
        }
        return new Received(new ArrayList<>(documents.values()), manifest.optString("name", "Nearby decks"), conflicts);
    }

    int send(StudyLibrary library, StudyLibrary.Document selected) throws Exception {
        File file = library.pdf(selected.id);
        long size = file.length();
        if (size <= 0 || size > StudyLibrary.MAX_PDF_BYTES) throw new IOException("This PDF cannot be sent.");
        JSONObject info = new JSONObject().put("name", selected.title).put("document", selected.id)
                .put("size", size).put("state", selected.state);
        if (selected.baseline != null) {
            info.put("peer", selected.baseline.getString("peer"))
                    .put("baseline", selected.baseline.getJSONObject("state"));
        }
        byte[] metadata = info.toString().getBytes(StandardCharsets.UTF_8);
        if (metadata.length > MAX_STATE) throw new IOException("The study data is too large to send.");
        HttpsURLConnection connection = connect("/v1/upload");
        try {
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/octet-stream");
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(4L + metadata.length + size);
            try (FileInputStream input = new FileInputStream(file);
                 DataOutputStream output = new DataOutputStream(connection.getOutputStream())) {
                output.writeInt(metadata.length);
                output.write(metadata);
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            }
            JSONObject result = readResponse(connection);
            JSONObject state = result.getJSONObject("state");
            library.save(new StudyLibrary.Document(selected.id, selected.title, state,
                    new JSONObject().put("peer", result.getString("peer"))
                            .put("state", new JSONObject(state.toString()))));
            return result.optInt("conflicts");
        } finally {
            connection.disconnect();
        }
    }

    private HttpsURLConnection connect(String path) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL("https", selectedHost, port, path).openConnection(Proxy.NO_PROXY);
        connection.setSSLSocketFactory(tls.getSocketFactory());
        // The trust manager verifies the certificate from the QR code in place of a DNS name.
        connection.setHostnameVerifier((host, session) -> selectedHost.equals(host));
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(3500);
        connection.setReadTimeout("/v1/hello".equals(path) ? 4000 : 25000);
        connection.setRequestProperty("Authorization", "Bearer " + key);
        return connection;
    }

    private static final class PairingRejected extends IOException {
        PairingRejected() {
            super("The desktop rejected this pairing code. Generate a fresh QR code in Nearby.");
        }
    }

    private JSONObject json(String path, JSONObject body) throws Exception {
        HttpsURLConnection connection = connect(path);
        try {
            if (body != null) {
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                if (bytes.length > MAX_STATE) throw new IOException("The study update is too large.");
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out = connection.getOutputStream()) { out.write(bytes); }
            }
            return readResponse(connection);
        } finally {
            connection.disconnect();
        }
    }

    private static JSONObject readResponse(HttpsURLConnection connection) throws Exception {
        int status = connection.getResponseCode();
        if (status == 403) throw new PairingRejected();
        InputStream source = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
        if (source == null) throw new IOException("The desktop could not complete the transfer.");
        try (InputStream in = source; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = in.read(buffer)) != -1) {
                if (out.size() + count > MAX_STATE) throw new IOException("The desktop returned too much study data.");
                out.write(buffer, 0, count);
            }
            JSONObject response = new JSONObject(out.toString("UTF-8"));
            if (status != 200) throw new IOException(response.optString("error", "Nearby transfer failed."));
            return response;
        }
    }
}
