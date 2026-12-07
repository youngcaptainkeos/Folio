package io.folioreader.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.text.InputFilter;
import android.util.Log;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class ReaderActivity extends Activity {
    private static final int OPEN_PDF = 11;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private StudyLibrary library;
    private StudyLibrary.Document document;
    private LinearLayout root;
    private int pageCount;
    private int renderRequest;
    private boolean busy;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        initialize(state == null ? null : state.getString("document"));
    }

    private void initialize(String previousId) {
        screen();
        root.addView(text("Opening your study library…", 16));
        worker.execute(() -> {
            try {
                StudyLibrary opened = new StudyLibrary(new java.io.File(getFilesDir(), "study"));
                StudyLibrary.Document previous = null;
                if (previousId != null) {
                    try {
                        previous = opened.load(previousId);
                    } catch (Exception error) {
                        Log.w("Folio", "Could not restore the previous document", error);
                    }
                }
                StudyLibrary.Document restored = previous;
                runOnUiThread(() -> {
                    if (isDestroyed() || isFinishing()) return;
                    library = opened;
                    showLibrary();
                    if (restored != null) open(restored);
                });
            } catch (Exception error) {
                Log.e("Folio", "Could not initialize the study library", error);
                runOnUiThread(() -> {
                    if (isDestroyed() || isFinishing()) return;
                    screen();
                    root.addView(text("Folio couldn’t open your study library.", 18));
                    root.addView(button("Try again", () -> initialize(previousId)));
                });
            }
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (document != null) state.putString("document", document.id);
    }

    @Override protected void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private LinearLayout column() {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        view.setPadding(dp(12), dp(8), dp(12), dp(8));
        return view;
    }

    private TextView text(String content, int size) {
        TextView label = new TextView(this);
        label.setText(content);
        label.setTextSize(size);
        label.setPadding(dp(6), dp(5), dp(6), dp(5));
        return label;
    }

    private Button button(String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(v -> action.run());
        return button;
    }

    private void screen() {
        root = column();
        root.setBackgroundColor(Color.rgb(23, 25, 27));
        setContentView(root);
    }

    private void showLibrary() {
        renderRequest++;
        document = null;
        screen();
        root.addView(text("Folio", 27));
        root.addView(button("Import PDF", this::pickPdf));
        root.addView(button("Nearby", this::showReceive));
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = column();
        scroll.addView(list);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        try {
            var documents = library.list();
            if (documents.isEmpty()) list.addView(text("Import a PDF to start studying.", 15));
            for (StudyLibrary.Document item : documents) {
                list.addView(button(item.title + "  ·  Page " + item.state.optInt("position", 1), () -> open(item)));
            }
        } catch (Exception error) {
            showError(error);
        }
    }

    private void pickPdf() {
        if (busy) return;
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        picker.setType("application/pdf");
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        startActivityForResult(picker, OPEN_PDF);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        var scan = IntentIntegrator.parseActivityResult(request, result, data);
        if (scan != null) {
            if (scan.getContents() != null) previewNearby(scan.getContents());
            return;
        }
        if (request != OPEN_PDF || result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        background(() -> {
            String title = "Document.pdf";
            try (Cursor cursor = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME},
                    null, null, null)) {
                if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) title = cursor.getString(0);
            }
            try (InputStream stream = getContentResolver().openInputStream(uri)) {
                if (stream == null) throw new IOException("Couldn't open the selected PDF.");
                StudyLibrary.Document imported = library.receive(stream, title, null, -1);
                runOnUiThread(() -> { if (!isDestroyed()) open(imported); });
            }
        });
    }

    private void showReceive() {
        if (busy) return;
        EditText code = field("Pairing code", "", 2048);
        code.setSingleLine(true);
        LinearLayout content = column();
        content.addView(text("Open a PDF on your computer and choose Nearby. Keep both devices on the same Wi-Fi or hotspot.", 15));
        content.addView(code);
        new AlertDialog.Builder(this).setTitle("Nearby").setView(content)
                .setNegativeButton("Cancel", null)
                .setNeutralButton("Scan QR", (dialog, button) -> new IntentIntegrator(this)
                        .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                        .setPrompt("Scan the Folio pairing code").setBeepEnabled(false).initiateScan())
                .setPositiveButton("Connect", (dialog, button) -> previewNearby(code.getText().toString()))
                .show();
    }

    private void previewNearby(String code) {
        Toast.makeText(this, "Looking for the paired desktop…", Toast.LENGTH_SHORT).show();
        background(() -> {
            NearbyClient peer = new NearbyClient(code.trim());
            JSONObject preview = peer.preview();
            boolean sync = "sync".equals(preview.getString("mode"));
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                new AlertDialog.Builder(this).setTitle(preview.optString("name", "PDF"))
                        .setMessage(sync ? "Exchange bookmarks, text notes and reading progress with this desktop."
                                : "Receive a local copy of this PDF.")
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton(sync ? "Sync" : "Receive", (dialog, button) -> receiveNearby(peer))
                        .show();
            });
        });
    }

    private void receiveNearby(NearbyClient peer) {
        Toast.makeText(this, "Transferring with Folio…", Toast.LENGTH_SHORT).show();
        background(() -> {
            NearbyClient.Received received = peer.receive(library);
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                open(received.document);
                if (received.conflicts > 0) Toast.makeText(this, "Synced. Kept the desktop version of " +
                        received.conflicts + " conflicting changes.", Toast.LENGTH_LONG).show();
            });
        });
    }

    private void open(StudyLibrary.Document selected) {
        document = selected;
        pageCount = 0;
        showPage(selected.state.optInt("position", 1));
    }

    private void showPage(int requested) {
        StudyLibrary.Document selected = document;
        int request = ++renderRequest;
        int width = Math.min(1600, getResources().getDisplayMetrics().widthPixels);
        worker.execute(() -> {
            try (PdfRenderer reader = StudyLibrary.openPdf(library.pdf(selected.id))) {
                int total = reader.getPageCount();
                if (total == 0) throw new IOException("The PDF has no readable pages.");
                int number = Math.max(1, Math.min(total, requested));
                try (PdfRenderer.Page page = reader.openPage(number - 1)) {
                    double scale = Math.min((double) width / page.getWidth(), 2400.0 / page.getHeight());
                    Bitmap bitmap = Bitmap.createBitmap(Math.max(1, (int) (page.getWidth() * scale)),
                            Math.max(1, (int) (page.getHeight() * scale)), Bitmap.Config.ARGB_8888);
                    bitmap.eraseColor(Color.WHITE);
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    runOnUiThread(() -> {
                        if (request != renderRequest || isDestroyed()) {
                            bitmap.recycle();
                            return;
                        }
                        pageCount = total;
                        changeState(() -> selected.state.put("position", number));
                        showReader(bitmap, number);
                    });
                }
            } catch (Exception error) {
                runOnUiThread(() -> { if (request == renderRequest && !isDestroyed()) showError(error); });
            }
        });
    }

    private void showReader(Bitmap bitmap, int number) {
        screen();
        root.addView(text(document.title, 18));
        LinearLayout nav = new LinearLayout(this);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        Button back = button("‹", () -> showPage(number - 1));
        back.setContentDescription("Previous page");
        back.setEnabled(number > 1);
        Button next = button("›", () -> showPage(number + 1));
        next.setContentDescription("Next page");
        next.setEnabled(number < pageCount);
        nav.addView(back);
        TextView location = text("Page " + number + " / " + pageCount, 14);
        location.setGravity(Gravity.CENTER);
        nav.addView(location, new LinearLayout.LayoutParams(0, -2, 1));
        nav.addView(next);
        root.addView(nav);
        ScrollView scroll = new ScrollView(this);
        LinearLayout pageContent = column();
        scroll.addView(pageContent);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        ImageView image = new ImageView(this);
        image.setAdjustViewBounds(true);
        image.setImageBitmap(bitmap);
        image.setContentDescription("PDF page " + number);
        pageContent.addView(image, new LinearLayout.LayoutParams(-1, -2));
        try {
            JSONArray bookmark = document.state.getJSONObject("bookmarks").optJSONArray(String.valueOf(number));
            if (bookmark != null) {
                pageContent.addView(text("Bookmarked · " + bookmark.optString(0), 14));
                if (!bookmark.optString(1).isEmpty()) pageContent.addView(text(bookmark.optString(1), 14));
            }
            JSONObject notes = document.state.getJSONObject("notes");
            for (Iterator<String> keys = notes.keys(); keys.hasNext();) {
                JSONObject note = notes.getJSONObject(keys.next());
                if (note.optInt("page") == number) {
                    String words = note.optString("quote");
                    pageContent.addView(button(words.isEmpty() ? note.optString("body") :
                            words + "\n" + note.optString("body"), () -> editNote(number, bitmap, note)));
                }
            }
            Button read = button(StudyLibrary.isRead(document, number) ? "Read ✓" : "Mark read", () -> {
                changeState(() -> StudyLibrary.toggleRead(document, number));
                showReader(bitmap, number);
            });
            LinearLayout actions = new LinearLayout(this);
            actions.addView(read, new LinearLayout.LayoutParams(0, -2, 1));
            actions.addView(button("Bookmark", () -> editBookmark(number, bitmap)), new LinearLayout.LayoutParams(0, -2, 1));
            actions.addView(button("Add note", () -> editNote(number, bitmap, null)), new LinearLayout.LayoutParams(0, -2, 1));
            root.addView(actions);
        } catch (Exception error) {
            showError(error);
        }
        root.addView(button("Library", this::showLibrary));
    }

    private EditText field(String hint, String value, int maxLength) {
        EditText input = new EditText(this);
        input.setHint(hint);
        input.setText(value);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLength)});
        return input;
    }

    private void editBookmark(int number, Bitmap bitmap) {
        JSONObject bookmarks = document.state.optJSONObject("bookmarks");
        String key = String.valueOf(number);
        JSONArray old = bookmarks.optJSONArray(key);
        LinearLayout fields = column();
        EditText title = field("Title", old == null ? "" : old.optString(0), 120);
        EditText description = field("Bookmark note", old == null ? "" : old.optString(1), 1000);
        fields.addView(title);
        fields.addView(description);
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle("Bookmark page " + number)
                .setView(fields).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (ignored, which) -> {
                    String name = title.getText().toString().trim();
                    changeState(() -> bookmarks.put(key, new JSONArray()
                            .put(name.isEmpty() ? "Page " + number : name).put(description.getText().toString().trim())));
                    showReader(bitmap, number);
                });
        if (old != null) dialog.setNeutralButton("Remove", (ignored, which) -> {
            changeState(() -> bookmarks.remove(key));
            showReader(bitmap, number);
        });
        dialog.show();
    }

    private void editNote(int number, Bitmap bitmap, JSONObject existing) {
        EditText note = field("Page note", existing == null ? "" : existing.optString("body"), 24000);
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle(existing == null ? "Add note" : "Edit note")
                .setView(note).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (ignored, which) -> {
                    String body = note.getText().toString().trim();
                    if (existing != null) changeState(() -> existing.put("body", body).put("annotate", true));
                    else if (!body.isEmpty()) {
                        String id = UUID.randomUUID().toString();
                        changeState(() -> document.state.getJSONObject("notes").put(id,
                                new JSONObject().put("id", id).put("page", number).put("body", body)
                                        .put("rects", new JSONArray()).put("color", "lime").put("annotate", true)));
                    }
                    showReader(bitmap, number);
                });
        if (existing != null) dialog.setNeutralButton("Remove", (ignored, which) -> {
            changeState(() -> document.state.getJSONObject("notes").remove(existing.getString("id")));
            showReader(bitmap, number);
        });
        dialog.show();
    }

    private interface Operation { void run() throws Exception; }

    private void background(Operation operation) {
        if (busy) return;
        busy = true;
        worker.execute(() -> {
            try { operation.run(); }
            catch (Exception error) { runOnUiThread(() -> { if (!isDestroyed()) showError(error); }); }
            finally { runOnUiThread(() -> busy = false); }
        });
    }

    private void changeState(Operation change) {
        try {
            change.run();
            library.save(document);
        } catch (Exception error) {
            showError(error);
        }
    }

    private void showError(Exception error) {
        Log.w("Folio", "Could not complete study action", error);
        Toast.makeText(this, error.getMessage() == null ? "Folio couldn't complete this action." : error.getMessage(),
                Toast.LENGTH_LONG).show();
    }
}
