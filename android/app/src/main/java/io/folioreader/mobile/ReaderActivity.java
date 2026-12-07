package io.folioreader.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.provider.DocumentsContract;
import android.text.InputFilter;
import android.text.SpannableString;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class ReaderActivity extends Activity {
    private static final int OPEN_PDF = 11;
    private static final int OPEN_FOLDER = 12;
    private static final int CAMERA_PERMISSION = 13;
    private SharedPreferences settings;
    private FolioStyle style;
    private StudyLibrary demoLibrary;
    private List<StudyLibrary.Document> collection = new ArrayList<>();
    private boolean demo;
    private int tourStep = -1;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private StudyLibrary library;
    private StudyLibrary.Document document;
    private LinearLayout root;
    private int pageCount;
    private int renderRequest;
    private boolean busy;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("appearance", MODE_PRIVATE);
        applyStyle();
        initialize(state == null ? null : state.getString("document"));
    }

    private void applyStyle() {
        try {
            style = new FolioStyle(this, settings.getString("palette", "vscode-2026"),
                    settings.getString("mode", "dark"));
            style.systemBars();
        } catch (Exception error) {
            Log.e("Folio", "Could not load theme assets", error);
        }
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
                    if (restored != null) openSingle(restored);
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
        TextView label = style == null ? new TextView(this) : style.text(content, size, "ink", false);
        label.setText(content);
        label.setTextSize(size);
        label.setPadding(dp(6), dp(5), dp(6), dp(5));
        return label;
    }

    private Button button(String label, Runnable action) {
        if (style != null) return style.button(label, false, action);
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(v -> action.run());
        return button;
    }

    private void screen() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(style == null ? Color.rgb(23, 25, 27) : style.color("bg"));
        setContentView(root);
    }

    private void showLibrary() {
        renderRequest++;
        document = null;
        demo = false;
        tourStep = -1;
        collection = new ArrayList<>();
        screen();
        if (style == null) {
            root.addView(text("Folio", 27));
            root.addView(button("Open a document", this::pickPdf));
            root.addView(button("Nearby", this::showReceive));
            return;
        }
        addHeader();
        ScrollView scroll = new ScrollView(this);
        LinearLayout home = style.column();
        home.setPadding(dp(16), dp(24), dp(16), dp(24));
        scroll.setFillViewport(true);
        scroll.addView(home);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout hero = card("surface", 18, 20);
        hero.setGravity(Gravity.CENTER_HORIZONTAL);
        hero.setPadding(dp(16), dp(30), dp(16), dp(24));
        TextView title = style.text("Study library", 37, "ink", true);
        title.setLetterSpacing(-0.045f);
        title.setGravity(Gravity.CENTER);
        hero.addView(title);
        TextView summary = style.text(
                "Read, annotate, and track your progress across a whole folder of slides.",
                15, "muted", false);
        summary.setGravity(Gravity.CENTER);
        addSpaced(hero, summary, 15);
        addSpaced(hero, style.button("Open study folder", true, this::pickFolder), 22);
        addSpaced(hero, button("Open a document", this::pickPdf), 8);
        addSpaced(hero, button("Try the demo", () -> startDemo(false)), 8);
        home.addView(hero, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout recent = style.column();
        int request = renderRequest;
        worker.execute(() -> {
            try {
                List<StudyLibrary.Document> documents = library.list();
                runOnUiThread(() -> {
                    if (isDestroyed() || request != renderRequest) return;
                    if (documents.isEmpty() && !settings.getBoolean("tourSeen", false)) {
                        addSpaced(home, welcomeCard(), 12);
                    }
                    if (!documents.isEmpty()) {
                        recent.addView(style.text("Pick up where you left off", 19, "ink", true));
                        addRecentFolders(recent, documents);
                        for (StudyLibrary.Document item : documents) {
                            addSpaced(recent, recentCard(item.title,
                                    "PDF  ·  Page " + item.state.optInt("position", 1),
                                    () -> openSingle(item)), 10);
                        }
                        addSpaced(home, recent, 28);
                    }
                });
            } catch (Exception error) {
                runOnUiThread(() -> {
                    if (isDestroyed() || request != renderRequest) return;
                    showError(error);
                    addSpaced(home, button("Retry loading recent documents", this::showLibrary), 12);
                });
            }
        });
    }

    private LinearLayout card(String fill, int radius, int padding) {
        LinearLayout card = style.column();
        card.setBackground(style.surface(fill, "line", radius));
        card.setPadding(dp(padding), dp(padding), dp(padding), dp(padding));
        return card;
    }

    private void addSpaced(LinearLayout parent, android.view.View child, int gap) {
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-1, -2);
        layout.topMargin = dp(gap);
        parent.addView(child, layout);
    }

    private void addHeader() {
        if (style == null) return;
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(12), dp(5), dp(12), dp(5));
        header.setBackground(style.surface("surface", "line", 0));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.folio_icon);
        header.addView(logo, new LinearLayout.LayoutParams(dp(36), dp(36)));
        TextView brand = style.text("folio.", 25, "ink", true);
        brand.setLetterSpacing(-0.06f);
        SpannableString colored = new SpannableString("folio.");
        colored.setSpan(new ForegroundColorSpan(style.color("aux")), 4, 5, 0);
        brand.setText(colored);
        header.addView(brand, new LinearLayout.LayoutParams(0, -2, 1));
        if (document != null) addControl(header, "Home", this::showLibrary);
        addHeaderIcon(header, R.drawable.ic_phone, "Nearby", this::showReceive);
        addHeaderIcon(header, R.drawable.ic_settings, "Settings", this::showSettings);
        root.addView(header, new LinearLayout.LayoutParams(-1, -2));
    }

    private void addHeaderIcon(LinearLayout header, int icon, String label, Runnable action) {
        android.widget.ImageButton button = new android.widget.ImageButton(this);
        button.setImageResource(icon);
        button.setColorFilter(style.color("muted"));
        button.setContentDescription(label);
        button.setTooltipText(label);
        button.setBackground(new android.graphics.drawable.RippleDrawable(
                android.content.res.ColorStateList.valueOf(0x33999999), null,
                style.surface("surface", null, 10)));
        button.setOnClickListener(view -> action.run());
        header.addView(button, new LinearLayout.LayoutParams(dp(48), dp(48)));
    }

    private Button addControl(LinearLayout row, String label, Runnable action) {
        Button control = button(label, action);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, -2);
        params.setMarginStart(dp(6));
        row.addView(control, params);
        return control;
    }

    private LinearLayout welcomeCard() {
        LinearLayout welcome = card("raised", 12, 16);
        welcome.addView(style.text("Let’s get started", 16, "ink", true));
        addSpaced(welcome, style.text(
                "Try Folio’s main features in a sample study folder. The guided tour takes about two minutes.",
                14, "muted", false), 6);
        LinearLayout actions = new LinearLayout(this);
        actions.setGravity(Gravity.END);
        addControl(actions, "Skip for now", () -> {
            settings.edit().putBoolean("tourSeen", true).apply();
            ((LinearLayout) welcome.getParent()).removeView(welcome);
        });
        Button start = style.button("Start tour", true, () -> startDemo(true));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, -2);
        params.setMarginStart(dp(8));
        actions.addView(start, params);
        addSpaced(welcome, actions, 12);
        return welcome;
    }

    private LinearLayout recentCard(String name, String info, Runnable open) {
        LinearLayout card = card("surface", 13, 12);
        TextView title = style.text(name, 16, "ink", true);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        card.addView(title);
        addSpaced(card, style.text(info, 13, "muted", false), 4);
        card.setForeground(new android.graphics.drawable.RippleDrawable(
                android.content.res.ColorStateList.valueOf(0x33999999), null,
                style.surface("surface", null, 13)));
        card.setFocusable(true);
        card.setOnClickListener(view -> open.run());
        return card;
    }

    private AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(this, style != null && style.light
                ? android.R.style.Theme_Material_Light_Dialog_Alert
                : android.R.style.Theme_Material_Dialog_Alert);
    }

    private void showSettings() {
        if (style == null) return;
        LinearLayout content = column();
        content.addView(text("Appearance", 17));
        List<String> ids = new ArrayList<>();
        List<String> names = new ArrayList<>();
        style.themes.keys().forEachRemaining(id -> {
            ids.add(id);
            names.add(style.themes.optJSONObject(id).optString("label", id));
        });
        android.widget.Spinner palettes = new android.widget.Spinner(content.getContext(),
                android.widget.Spinner.MODE_DROPDOWN);
        setChoices(palettes, names.toArray(new String[0]),
                ids.indexOf(settings.getString("palette", "vscode-2026")));
        palettes.setContentDescription("Color theme");
        content.addView(palettes);
        android.widget.Spinner modes = new android.widget.Spinner(content.getContext());
        String[] modeIds = {"dark", "light", "system"};
        setChoices(modes, new String[]{"Dark", "Light", "Follow system"},
                java.util.Arrays.asList(modeIds).indexOf(settings.getString("mode", "dark")));
        modes.setContentDescription("Theme mode");
        content.addView(modes);
        dialog().setTitle("Settings").setView(content).setNegativeButton("Cancel", null)
                .setPositiveButton("Done", (ignored, which) -> {
                    settings.edit().putString("palette", ids.get(palettes.getSelectedItemPosition()))
                            .putString("mode", modeIds[modes.getSelectedItemPosition()]).apply();
                    applyStyle();
                    if (document == null) showLibrary();
                    else showPage(document.state.optInt("position", 1));
                }).show();
    }

    private void setChoices(android.widget.Spinner spinner, String[] labels, int selected) {
        var adapter = new android.widget.ArrayAdapter<>(this,
                android.R.layout.simple_spinner_item, labels);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        spinner.setAdapter(adapter);
        spinner.setSelection(Math.max(0, selected));
    }

    private void startDemo(boolean guided) {
        if (busy) return;
        background(() -> {
            StudyLibrary samples = new StudyLibrary(new java.io.File(getFilesDir(), "demo"));
            List<StudyLibrary.Document> decks = new ArrayList<>();
            String[] names = {"Getting started", "Reading and progress", "Bookmarks and notes"};
            for (int i = 0; i < names.length; i++) {
                try (InputStream pdf = getAssets().open("demo-0" + (i + 1) + ".pdf")) {
                    decks.add(samples.receive(pdf, names[i], null, -1));
                }
            }
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                demoLibrary = samples;
                demo = true;
                tourStep = guided ? 0 : -1;
                if (guided) settings.edit().putBoolean("tourSeen", true).apply();
                collection = decks;
                open(decks.get(0));
            });
        });
    }

    private void pickFolder() {
        if (busy) return;
        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), OPEN_FOLDER);
    }

    private void importFolder(Uri tree) {
        background(() -> {
            String folderId = DocumentsContract.getTreeDocumentId(tree);
            Uri folder = DocumentsContract.buildDocumentUriUsingTree(tree, folderId);
            String title = displayName(folder, "Study folder");
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, folderId);
            List<StudyLibrary.Document> decks = new ArrayList<>();
            int skipped = 0;
            try (Cursor cursor = getContentResolver().query(children, new String[]{
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID, OpenableColumns.DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null)) {
                if (cursor == null) throw new IOException("Couldn’t open the selected folder.");
                while (cursor.moveToNext()) {
                    String name = cursor.getString(1);
                    if (!"application/pdf".equals(cursor.getString(2))
                            && (name == null || !name.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf"))) continue;
                    Uri file = DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0));
                    try {
                        StudyLibrary.Document item = importPdf(file, name == null ? "Document.pdf" : name);
                        if (decks.stream().noneMatch(deck -> deck.id.equals(item.id))) decks.add(item);
                    } catch (Exception error) {
                        skipped++;
                        Log.w("Folio", "Could not import a PDF from the folder", error);
                    }
                }
            }
            if (decks.isEmpty()) throw new IOException("The folder has no readable PDFs.");
            decks.sort((first, second) -> first.title.compareToIgnoreCase(second.title));
            JSONArray ids = new JSONArray();
            for (StudyLibrary.Document deck : decks) ids.put(deck.id);
            getSharedPreferences("folders", MODE_PRIVATE).edit().putString(tree.toString(),
                    new JSONObject().put("title", title).put("ids", ids).toString()).apply();
            int unreadable = skipped;
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                openCollection(decks);
                if (unreadable > 0) Toast.makeText(this, "Skipped " + unreadable + " unreadable PDFs.",
                        Toast.LENGTH_LONG).show();
            });
        });
    }

    private void addRecentFolders(LinearLayout recent, List<StudyLibrary.Document> documents) {
        for (Object value : getSharedPreferences("folders", MODE_PRIVATE).getAll().values()) {
            if (!(value instanceof String)) continue;
            try {
                JSONObject folder = new JSONObject((String) value);
                JSONArray ids = folder.getJSONArray("ids");
                List<StudyLibrary.Document> decks = new ArrayList<>();
                for (int index = 0; index < ids.length(); index++) {
                    String id = ids.getString(index);
                    for (StudyLibrary.Document document : documents) {
                        if (id.equals(document.id)) {
                            decks.add(document);
                            break;
                        }
                    }
                }
                if (!decks.isEmpty()) addSpaced(recent, recentCard(folder.getString("title"),
                        "Study folder  ·  " + decks.size() + " PDFs", () -> openCollection(decks)), 10);
            } catch (org.json.JSONException error) {
                Log.w("Folio", "Could not load a study folder", error);
            }
        }
    }

    private void openCollection(List<StudyLibrary.Document> decks) {
        demo = false;
        tourStep = -1;
        collection = decks;
        open(decks.get(0));
    }

    private void openSingle(StudyLibrary.Document item) {
        openCollection(java.util.Collections.singletonList(item));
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
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (request == OPEN_FOLDER) importFolder(uri);
        if (request == OPEN_PDF) background(() -> {
            StudyLibrary.Document imported = importPdf(uri, displayName(uri, "Document.pdf"));
            runOnUiThread(() -> { if (!isDestroyed()) openSingle(imported); });
        });
    }

    private String displayName(Uri uri, String fallback) {
        try (Cursor cursor = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME},
                null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) return cursor.getString(0);
        }
        return fallback;
    }

    private StudyLibrary.Document importPdf(Uri uri, String title) throws Exception {
        try (InputStream stream = getContentResolver().openInputStream(uri)) {
            if (stream == null) throw new IOException("Couldn’t open the selected PDF.");
            return library.receive(stream, title, null, -1);
        }
    }

    private void showReceive() {
        if (busy) return;
        EditText code = field("Pairing code", "", 2048);
        code.setSingleLine(true);
        LinearLayout content = column();
        content.addView(text("Open a PDF on your computer and choose Nearby. Keep both devices on the same Wi-Fi or hotspot.", 15));
        content.addView(code);
        dialog().setTitle("Nearby").setView(content)
                .setNegativeButton("Cancel", null)
                .setNeutralButton("Scan QR", (dialog, button) -> requestScanner())
                .setPositiveButton("Connect", (dialog, button) -> previewNearby(code.getText().toString()))
                .show();
    }

    private void requestScanner() {
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            dialog().setTitle("Camera unavailable")
                    .setMessage("Paste the pairing code to connect to your desktop.")
                    .setPositiveButton("Enter code", (ignored, which) -> showReceive())
                    .setNegativeButton("Cancel", null).show();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            launchScanner();
        } else {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION);
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != CAMERA_PERMISSION || isFinishing()) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            launchScanner();
            return;
        }
        AlertDialog.Builder denied = dialog().setTitle("Camera access is off")
                .setMessage("Allow camera access to scan the QR code, or paste the pairing code from desktop Folio.")
                .setPositiveButton("Enter code", (ignored, which) -> showReceive())
                .setNegativeButton("Cancel", null);
        if (results.length > 0 && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            denied.setNeutralButton("App settings", (ignored, which) -> startActivity(
                    new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null))));
        }
        denied.show();
    }

    private void launchScanner() {
        try {
            new IntentIntegrator(this).setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                    .setPrompt("Scan the Folio pairing code").setBeepEnabled(false).initiateScan();
        } catch (android.content.ActivityNotFoundException error) {
            showError(new IOException("Couldn’t open the scanner. Paste the pairing code in Nearby.", error));
            showReceive();
        }
    }

    private void previewNearby(String code) {
        Toast.makeText(this, "Looking for the paired desktop…", Toast.LENGTH_SHORT).show();
        background(() -> {
            NearbyClient peer = new NearbyClient(code.trim());
            JSONObject preview = peer.preview();
            boolean sync = "sync".equals(preview.getString("mode"));
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                dialog().setTitle(preview.optString("name", "PDF"))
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
                openSingle(received.document);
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
        StudyLibrary activeLibrary = demo ? demoLibrary : library;
        int request = ++renderRequest;
        int width = Math.min(1600, getResources().getDisplayMetrics().widthPixels);
        worker.execute(() -> {
            try (PdfRenderer reader = StudyLibrary.openPdf(activeLibrary.pdf(selected.id))) {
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
        int deckIndex = collection.indexOf(document);
        Button next = button("›", () -> {
            if (number < pageCount) showPage(number + 1);
            else open(collection.get(deckIndex + 1));
        });
        next.setContentDescription("Next page");
        next.setEnabled(number < pageCount || deckIndex + 1 < collection.size());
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
        AlertDialog.Builder dialog = dialog().setTitle("Bookmark page " + number)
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
        AlertDialog.Builder dialog = dialog().setTitle(existing == null ? "Add note" : "Edit note")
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
            (demo ? demoLibrary : library).save(document);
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
