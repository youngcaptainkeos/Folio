package io.folioreader.mobile;

import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.AtomicFile;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

final class StudyLibrary {
    static final long MAX_PDF_BYTES = 250L * 1024 * 1024;
    final File directory;

    StudyLibrary(File directory) throws IOException {
        this.directory = directory;
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Couldn't open the study library.");
    }

    static final class Document {
        final String id;
        final String title;
        final JSONObject state;
        JSONObject baseline;

        Document(String id, String title, JSONObject state, JSONObject baseline) {
            this.id = id;
            this.title = title;
            this.state = state;
            this.baseline = baseline;
        }
    }

    static JSONObject emptyState() throws Exception {
        return new JSONObject().put("position", 1).put("read", new JSONArray())
                .put("bookmarks", new JSONObject()).put("notes", new JSONObject());
    }

    File pdf(String id) {
        if (!id.matches("[0-9a-f]{64}")) throw new IllegalArgumentException("Invalid document ID.");
        return new File(directory, id + ".pdf");
    }

    List<Document> list() throws IOException {
        List<Document> documents = new ArrayList<>();
        File[] files = directory.listFiles((dir, name) -> name.matches("[0-9a-f]{64}\\.pdf"));
        if (files == null) throw new IOException("Couldn’t list the study library.");
        for (File file : files) {
            String id = file.getName().substring(0, 64);
            try {
                Document document = load(id);
                if (document != null) documents.add(document);
            } catch (IOException | JSONException error) {
                Log.w("Folio", "Could not read document metadata", error);
            }
        }
        documents.sort((first, second) -> first.title.compareToIgnoreCase(second.title));
        return documents;
    }

    Document load(String id) throws IOException, JSONException {
        if (!pdf(id).isFile()) return null;
        AtomicFile store = stateFile(id);
        byte[] bytes;
        try {
            bytes = store.readFully();
        } catch (FileNotFoundException missing) {
            return null;
        }
        JSONObject data = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        JSONObject state = data.getJSONObject("state");
        state.getJSONArray("read");
        state.getJSONObject("bookmarks");
        state.getJSONObject("notes");
        return new Document(id, data.getString("title"), state, data.optJSONObject("baseline"));
    }

    void save(Document doc) throws Exception {
        AtomicFile target = stateFile(doc.id);
        byte[] data = new JSONObject().put("title", doc.title).put("state", doc.state)
                .put("baseline", doc.baseline).toString().getBytes(StandardCharsets.UTF_8);
        FileOutputStream stream = target.startWrite();
        try {
            stream.write(data);
            target.finishWrite(stream);
        } catch (IOException error) {
            target.failWrite(stream);
            throw error;
        }
    }

    private AtomicFile stateFile(String id) {
        return new AtomicFile(new File(directory, id + ".json"));
    }

    Document receive(InputStream stream, String title, String expectedId, long expectedBytes) throws Exception {
        File temporary = File.createTempFile("import-", ".part", directory);
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long size = 0;
            try (FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = stream.read(buffer)) != -1) {
                    size += count;
                    if (size > MAX_PDF_BYTES || (expectedBytes >= 0 && size > expectedBytes))
                        throw new IOException("The PDF exceeds its size limit.");
                    digest.update(buffer, 0, count);
                    output.write(buffer, 0, count);
                }
            }
            String id = hex(digest.digest());
            if (expectedId != null && (!expectedId.equals(id) || expectedBytes != size))
                throw new IOException("The PDF transfer could not be verified.");
            Document existing = load(id);
            if (existing != null) return existing;
            try (PdfRenderer renderer = openPdf(temporary)) {
                if (renderer.getPageCount() == 0) throw new IOException("The PDF has no readable pages.");
            }
            if (!temporary.renameTo(pdf(id))) throw new IOException("Couldn't save the PDF.");
            Document document = new Document(id, title, emptyState(), null);
            save(document);
            return document;
        } finally {
            temporary.delete();
        }
    }

    static PdfRenderer openPdf(File file) throws IOException {
        ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
        try {
            return new PdfRenderer(descriptor);
        } catch (IOException | RuntimeException error) {
            try {
                descriptor.close();
            } catch (IOException closeError) {
                error.addSuppressed(closeError);
            }
            throw error;
        }
    }

    static String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            result.append(Character.forDigit((value >>> 4) & 15, 16));
            result.append(Character.forDigit(value & 15, 16));
        }
        return result.toString();
    }

    static boolean isRead(Document doc, int page) {
        JSONArray read = doc.state.optJSONArray("read");
        for (int index = 0; read != null && index < read.length(); index++) {
            if (read.optInt(index) == page) return true;
        }
        return false;
    }

    static void toggleRead(Document doc, int page) throws Exception {
        JSONArray read = doc.state.getJSONArray("read");
        for (int index = 0; index < read.length(); index++) {
            if (read.getInt(index) == page) {
                read.remove(index);
                return;
            }
        }
        read.put(page);
    }
}
