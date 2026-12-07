package io.folioreader.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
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
import android.widget.AbsListView;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.journeyapps.barcodescanner.ScanIntentResult;
import com.journeyapps.barcodescanner.ScanOptions;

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
    private static final int SCAN_QR = 14;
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
    private int currentPage = 1;
    private float[] pageRatios;
    private java.io.File readingFile;
    private StudyLibrary readingLibrary;
    private PdfScrollAdapter pageAdapter;
    private ListView pageList;
    private Button pageIndicator;
    private TextView progressText;
    private ProgressBar readingProgress;
    private Button markRead;
    private final android.os.Handler positionHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable saveReadingPosition = this::persistReadingPosition;
    private boolean readingOnly;
    private float zoom = 1;
    private StudyLibrary.Document rewindDocument;
    private int rewindPage;
    private int renderRequest;
    private boolean busy;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("appearance", MODE_PRIVATE);
        applyStyle();
        zoom = ReaderSettings.ZOOM_VALUES[ReaderSettings.defaultZoomIndex(settings)];
        initialize(state == null ? null : state.getString("document"),
                state == null ? null : state.getStringArrayList("collection"));
    }

    private void applyStyle() {
        style = new FolioStyle(this, settings.getString("palette", "vscode-2026"),
                settings.getString("mode", "dark"));
        style.systemBars();
    }

    private void initialize(String previousId, List<String> previousCollection) {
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
                List<StudyLibrary.Document> restoredDecks = new ArrayList<>();
                if (restored != null && previousCollection != null) {
                    for (String id : previousCollection) {
                        try {
                            StudyLibrary.Document item = id.equals(restored.id) ? restored : opened.load(id);
                            if (item != null) restoredDecks.add(item);
                        } catch (Exception error) {
                            Log.w("Folio", "Could not restore a deck", error);
                        }
                    }
                }
                runOnUiThread(() -> {
                    if (isDestroyed() || isFinishing()) return;
                    library = opened;
                    showLibrary();
                    if (restored != null) {
                        collection = restoredDecks.isEmpty() ? java.util.Collections.singletonList(restored) : restoredDecks;
                        open(restored);
                    }
                });
            } catch (Exception error) {
                Log.e("Folio", "Could not initialize the study library", error);
                runOnUiThread(() -> {
                    if (isDestroyed() || isFinishing()) return;
                    screen();
                    root.addView(text("Folio couldn’t open your study library.", 18));
                    root.addView(button("Try again", () -> initialize(previousId, previousCollection)));
                });
            }
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        persistReadingPosition();
        if (document != null && !demo) {
            state.putString("document", document.id);
            ArrayList<String> ids = new ArrayList<>();
            for (StudyLibrary.Document deck : collection) ids.add(deck.id);
            state.putStringArrayList("collection", ids);
        }
    }

    @Override protected void onPause() {
        persistReadingPosition();
        super.onPause();
    }

    @Override protected void onDestroy() {
        positionHandler.removeCallbacks(saveReadingPosition);
        if (pageAdapter != null) pageAdapter.close();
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
        TextView label = style.text(content, size, "ink", false);
        label.setPadding(dp(6), dp(5), dp(6), dp(5));
        return label;
    }

    private Button button(String label, Runnable action) {
        return style.button(label, false, action);
    }

    private void screen() {
        if (pageAdapter != null) pageAdapter.close();
        pageAdapter = null;
        pageList = null;
        pageIndicator = null;
        progressText = null;
        readingProgress = null;
        markRead = null;
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(style.color("bg"));
        setContentView(root);
    }

    private void showLibrary() {
        persistReadingPosition();
        renderRequest++;
        document = null;
        demo = false;
        tourStep = -1;
        collection = new ArrayList<>();
        rewindDocument = null;
        readingOnly = false;
        zoom = ReaderSettings.ZOOM_VALUES[ReaderSettings.defaultZoomIndex(settings)];
        screen();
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
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(12), dp(5), dp(12), dp(5));
        header.setBackground(style.surface("surface", "line", 0));
        LinearLayout identity = new LinearLayout(this);
        identity.setGravity(Gravity.CENTER_VERTICAL);
        identity.setMinimumHeight(dp(48));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.folio_icon);
        identity.addView(logo, new LinearLayout.LayoutParams(dp(36), dp(36)));
        TextView brand = style.text("folio.", 25, "ink", true);
        brand.setLetterSpacing(-0.06f);
        SpannableString colored = new SpannableString("folio.");
        colored.setSpan(new ForegroundColorSpan(style.color("aux")), 4, 5, 0);
        brand.setText(colored);
        identity.addView(brand);
        if (document != null) {
            identity.setContentDescription("Home");
            identity.setTooltipText("Home");
            brand.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            identity.setFocusable(true);
            identity.setOnClickListener(view -> showLibrary());
        }
        header.addView(identity);
        header.addView(new android.widget.Space(this), new LinearLayout.LayoutParams(0, 1, 1));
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
        return new AlertDialog.Builder(this, style.light
                ? android.R.style.Theme_Material_Light_Dialog_Alert
                : android.R.style.Theme_Material_Dialog_Alert);
    }

    private void showSettings() {
        int previousZoom = ReaderSettings.defaultZoomIndex(settings);
        new ReaderSettings(this, style, settings, () -> {
            int selectedZoom = ReaderSettings.defaultZoomIndex(settings);
            if (selectedZoom != previousZoom) zoom = ReaderSettings.ZOOM_VALUES[selectedZoom];
            applyStyle();
            if (document == null) showLibrary();
            else if (pageList != null) showReader(currentPage);
            else showPage(document.state.optInt("position", 1));
        }).show();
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
                rewindDocument = null;
                open(decks.get(0), guided ? 1 : decks.get(0).state.optInt("position", 1));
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
            saveFolder(tree.toString(), title, decks);
            int unreadable = skipped;
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                openCollection(decks);
                if (unreadable > 0) Toast.makeText(this, "Skipped " + unreadable + " unreadable PDFs.",
                        Toast.LENGTH_LONG).show();
            });
        });
    }

    private void saveFolder(String key, String title, List<StudyLibrary.Document> decks)
            throws org.json.JSONException {
        JSONArray ids = new JSONArray();
        for (StudyLibrary.Document deck : decks) ids.put(deck.id);
        getSharedPreferences("folders", MODE_PRIVATE).edit().putString(key,
                new JSONObject().put("title", title).put("ids", ids).toString()).apply();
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
        rewindDocument = null;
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
        if (request == SCAN_QR) {
            ScanIntentResult scan = ScanIntentResult.parseActivityResult(result, data);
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
        persistReadingPosition();
        EditText code = field("Pairing code", "", 2048);
        code.setSingleLine(true);
        LinearLayout content = column();
        content.addView(text("Open Nearby on the desktop to send or receive a PDF. Keep both devices on the same Wi-Fi or hotspot.", 15));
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
            ScanOptions options = new ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                    .setPrompt("Scan the Folio pairing code").setBeepEnabled(false);
            startActivityForResult(options.createScanIntent(this), SCAN_QR);
        } catch (android.content.ActivityNotFoundException error) {
            showError(new IOException("Couldn’t open the scanner. Paste the pairing code in Nearby.", error));
            showReceive();
        }
    }

    private void previewNearby(String code) {
        Toast.makeText(this, "Looking for the paired desktop…", Toast.LENGTH_SHORT).show();
        background(() -> {
            NearbyClient peer;
            JSONObject preview;
            try {
                peer = new NearbyClient(code.trim());
                preview = peer.preview();
            } catch (Exception error) {
                Log.w("Folio", "Nearby pairing failed", error);
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    dialog().setTitle("Nearby connection failed").setMessage(error.getMessage())
                            .setNegativeButton("Close", null)
                            .setPositiveButton("Try again", (ignored, which) -> showReceive())
                            .show();
                });
                return;
            }
            if ("upload".equals(preview.getString("mode"))) {
                List<StudyLibrary.Document> files = library.list();
                runOnUiThread(() -> {
                    if (!isFinishing() && !isDestroyed()) chooseNearbyUpload(peer, preview.optString("name"), files);
                });
                return;
            }
            JSONArray decks = preview.optJSONArray("decks");
            String details = "Notes, bookmarks, highlights and reading progress are included.";
            String message = decks == null ? details : decks.length() + " decks. " + details;
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                dialog().setTitle(preview.optString("name", "PDF"))
                        .setMessage(message)
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton("Receive", (dialog, button) -> receiveNearby(peer))
                        .show();
            });
        });
    }

    private void chooseNearbyUpload(NearbyClient peer, String folder, List<StudyLibrary.Document> files) {
        if (files.isEmpty()) {
            dialog().setTitle("Send to desktop").setMessage("Open a PDF in Folio before sending it.")
                    .setPositiveButton("Done", null).show();
            return;
        }
        String[] names = new String[files.size()];
        int selected = -1;
        for (int i = 0; i < files.size(); i++) {
            names[i] = files.get(i).title;
            if (!demo && document != null && document.id.equals(files.get(i).id)) selected = i;
        }
        int[] choice = {selected};
        AlertDialog picker = dialog().setTitle(folder.isEmpty() ? "Send to desktop" : "Send to " + folder)
                .setSingleChoiceItems(names, selected, (ignored, index) -> {
                    choice[0] = index;
                    ((AlertDialog) ignored).getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true);
                }).setNegativeButton("Cancel", null)
                .setPositiveButton("Send with notes", (ignored, which) -> sendNearby(peer, files.get(choice[0])))
                .show();
        picker.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(selected >= 0);
    }

    private void sendNearby(NearbyClient peer, StudyLibrary.Document selected) {
        Toast.makeText(this, "Sending PDF, notes and bookmarks…", Toast.LENGTH_SHORT).show();
        background(() -> {
            int conflicts = peer.send(library, selected);
            StudyLibrary.Document updated = library.load(selected.id);
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (!demo && updated != null && document != null && document.id.equals(updated.id)) {
                    for (int i = 0; i < collection.size(); i++) {
                        if (collection.get(i).id.equals(updated.id)) {
                            collection = new ArrayList<>(collection);
                            collection.set(i, updated);
                            break;
                        }
                    }
                    int page = currentPage;
                    screen();
                    open(updated, page);
                }
                String result = conflicts == 0 ? "Sent PDF, notes and bookmarks." :
                        "Sent. Desktop edits were kept where changes conflicted.";
                Toast.makeText(this, result, Toast.LENGTH_LONG).show();
            });
        });
    }

    private void receiveNearby(NearbyClient peer) {
        Toast.makeText(this, "Transferring with Folio…", Toast.LENGTH_SHORT).show();
        background(() -> {
            NearbyClient.Received received = peer.receive(library);
            if (received.documents.size() > 1) {
                StringBuilder identity = new StringBuilder("nearby:");
                for (StudyLibrary.Document item : received.documents) identity.append(item.id);
                saveFolder(identity.toString(), received.title, received.documents);
            }
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                openCollection(received.documents);
                if (received.conflicts > 0) Toast.makeText(this, "Synced. Kept the desktop version of " +
                        received.conflicts + " conflicting changes.", Toast.LENGTH_LONG).show();
            });
        });
    }

    private void open(StudyLibrary.Document selected) {
        open(selected, selected.state.optInt("position", 1));
    }

    private void open(StudyLibrary.Document selected, int page) {
        if (selected == document && pageList != null) {
            pageList.setSelectionFromTop(Math.max(0, Math.min(pageCount - 1, page - 1)), 0);
            return;
        }
        persistReadingPosition();
        document = selected;
        pageCount = 0;
        showPage(page);
    }

    private void showPage(int requested) {
        StudyLibrary.Document selected = document;
        StudyLibrary activeLibrary = demo ? demoLibrary : library;
        java.io.File file = activeLibrary.pdf(selected.id);
        int request = ++renderRequest;
        screen();
        if (!readingOnly) addHeader();
        root.addView(text("Opening document…", 15));
        worker.execute(() -> {
            try (PdfRenderer reader = StudyLibrary.openPdf(file)) {
                int total = reader.getPageCount();
                if (total == 0) throw new IOException("The PDF has no readable pages.");
                float[] sizes = new float[total];
                for (int i = 0; i < total; i++) {
                    if (Thread.currentThread().isInterrupted()) return;
                    try (PdfRenderer.Page page = reader.openPage(i)) {
                        sizes[i] = (float) page.getHeight() / page.getWidth();
                    }
                }
                runOnUiThread(() -> {
                    if (request != renderRequest || isDestroyed()) return;
                    readingFile = file;
                    readingLibrary = activeLibrary;
                    pageRatios = sizes;
                    pageCount = total;
                    showReader(Math.max(1, Math.min(total, requested)));
                });
            } catch (Exception error) {
                runOnUiThread(() -> {
                    if (request != renderRequest || isDestroyed()) return;
                    showLibrary();
                    showError(error);
                });
            }
        });
    }

    private void showReader(int number) {
        screen();
        currentPage = number;
        if (!readingOnly) {
            addHeader();
            addReaderToolbar();
        }
        ListView list = new ListView(this);
        list.setDivider(null);
        list.setSelector(new android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT));
        list.setPadding(dp(10), dp(8), dp(10), dp(8));
        list.setClipToPadding(false);
        PdfScrollAdapter adapter = new PdfScrollAdapter(this, worker, readingFile, pageRatios, zoom,
                dp(20), this::layoutPage);
        pageAdapter = adapter;
        pageList = list;
        list.setAdapter(adapter);
        list.setSelectionFromTop(number - 1, 0);
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        if (readingOnly) {
            addSpaced(root, button("Show reader controls", () -> {
                readingOnly = false;
                showReader(currentPage);
            }), 0);
        } else {
            if (tourStep >= 0) addSpaced(root, tourCard(), 0);
            addReaderDock();
        }
        list.setOnScrollListener(new AbsListView.OnScrollListener() {
            @Override public void onScrollStateChanged(AbsListView ignored, int state) {
                if (state == SCROLL_STATE_IDLE && pageList == list) persistReadingPosition();
            }

            @Override public void onScroll(AbsListView ignored, int first, int visible, int total) {
                if (pageList != list || visible == 0 || list.getHeight() == 0) return;
                int focusY = list.getPaddingTop() + dp(24);
                int active = first;
                for (int index = 0; index < list.getChildCount(); index++) {
                    if (list.getChildAt(index).getTop() > focusY) break;
                    active = first + index;
                }
                if (currentPage != active + 1) {
                    currentPage = active + 1;
                    updateReaderControls();
                }
                positionHandler.removeCallbacks(saveReadingPosition);
                positionHandler.postDelayed(saveReadingPosition, 350);
                adapter.renderNear(list);
            }
        });
        list.addOnLayoutChangeListener((view, left, top, right, bottom, previousLeft, previousTop, previousRight, previousBottom) -> {
            if (pageList == list && bottom > top) adapter.renderNear(list);
        });
        list.post(() -> {
            if (pageList == list) adapter.renderNear(list);
        });
        updateReaderControls();
    }

    private void persistReadingPosition() {
        positionHandler.removeCallbacks(saveReadingPosition);
        if (pageList == null || document == null || busy || currentPage == document.state.optInt("position", 1)) return;
        try {
            document.state.put("position", currentPage);
            readingLibrary.save(document);
        } catch (Exception error) {
            showError(error);
        }
    }

    private View layoutPage(int number, PdfPageView page, View viewport) {
        LinearLayout row = style.column();
        row.setPadding(0, 0, 0, dp(7));
        JSONArray bookmark = document.state.optJSONObject("bookmarks").optJSONArray(String.valueOf(number));
        List<JSONObject> notes = notesForPage(document, number);
        page.setNotes(notes);
        boolean hasMargin = !readingOnly && bookmark != null
                && getResources().getConfiguration().screenWidthDp >= 650;
        if (hasMargin) {
            LinearLayout spread = new LinearLayout(this);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(dp(168), -2);
            params.setMarginEnd(dp(10));
            spread.addView(bookmarkCard(bookmark, number), params);
            spread.addView(viewport, new LinearLayout.LayoutParams(0, -2, 1));
            row.addView(spread);
        } else {
            row.addView(viewport, new LinearLayout.LayoutParams(-1, -2));
        }
        if (readingOnly) return row;
        if (bookmark != null && !hasMargin) addSpaced(row, bookmarkCard(bookmark, number), 6);
        for (JSONObject note : notes) {
            boolean diagram = note.has("image");
            if (diagram || note.optBoolean("annotate") || !note.optString("body").isEmpty()) {
                String body = note.optString("body");
                String title = body.isEmpty() ? (diagram ? "Diagram capture" : "Page note") : body;
                addSpaced(row, recentCard(title, note.optString("quote"),
                        () -> { if (diagram) showDiagram(number, note); else editNote(number, note); }), 6);
            }
        }
        return row;
    }

    private void addReaderToolbar() {
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(8), 0, dp(8), 0);
        toolbar.setBackground(style.surface("surface", null, 0));
        if (collection.size() > 1) addControl(toolbar, "Decks", this::showDecks);
        TextView title = text(document.title, 13);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        pageIndicator = addControl(toolbar, "", () -> jumpToPage(currentPage));
        Button options = addControl(toolbar, "⋯", this::showReaderOptions);
        options.setContentDescription("Reader options");
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, -2));
    }

    private void showDecks() {
        if (collection.isEmpty()) return;
        String[] names = new String[collection.size()];
        for (int i = 0; i < names.length; i++) {
            StudyLibrary.Document item = collection.get(i);
            names[i] = item.title + " · " + item.state.optJSONArray("read").length() + " read";
        }
        dialog().setTitle("Deck index").setSingleChoiceItems(names, collection.indexOf(document),
                (list, index) -> {
                    list.dismiss();
                    StudyLibrary.Document selected = collection.get(index);
                    if (selected != document) openWithRewind(selected, selected.state.optInt("position", 1));
                }).setNegativeButton("Close", null).show();
    }

    private void jumpToPage(int number) {
        EditText entry = field("Page number", String.valueOf(number), 9);
        entry.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        entry.setSelectAllOnFocus(true);
        dialog().setTitle("Jump to page").setView(entry).setNegativeButton("Cancel", null)
                .setPositiveButton("Go", (ignored, which) -> {
                    try {
                        int target = Integer.parseInt(entry.getText().toString());
                        if (target >= 1 && target <= pageCount) openWithRewind(document, target);
                        else showError(new IllegalArgumentException("Enter a page from 1 to " + pageCount + "."));
                    } catch (NumberFormatException error) {
                        showError(new IllegalArgumentException("Enter a page number.", error));
                    }
                }).show();
    }

    private void openWithRewind(StudyLibrary.Document target, int page) {
        rewindDocument = document;
        rewindPage = currentPage;
        open(target, page);
    }

    private void showReaderOptions() {
        List<String> options = new ArrayList<>();
        List<Runnable> actions = new ArrayList<>();
        options.add("Bookmarks");
        actions.add(() -> showAnnotations(true));
        options.add("All notes");
        actions.add(() -> showAnnotations(false));
        options.add("Zoom");
        actions.add(this::chooseZoom);
        options.add("Hide reader controls");
        actions.add(() -> {
            readingOnly = true;
            showReader(currentPage);
        });
        if (rewindDocument != null) {
            options.add("Rewind me");
            actions.add(() -> openWithRewind(rewindDocument, rewindPage));
        }
        dialog().setTitle("Reader options").setItems(options.toArray(new String[0]),
                (ignored, which) -> actions.get(which).run()).show();
    }

    private void chooseZoom() {
        String[] labels = ReaderSettings.ZOOM_LABELS;
        float[] sizes = ReaderSettings.ZOOM_VALUES;
        int selected = 0;
        for (int i = 0; i < sizes.length; i++) if (sizes[i] == zoom) selected = i;
        dialog().setTitle("Zoom").setSingleChoiceItems(labels, selected, (list, index) -> {
            list.dismiss();
            zoom = sizes[index];
            showReader(currentPage);
        }).setNegativeButton("Close", null).show();
    }

    private List<JSONObject> notesForPage(StudyLibrary.Document item, int number) {
        List<JSONObject> notes = new ArrayList<>();
        JSONObject stored = item.state.optJSONObject("notes");
        for (Iterator<String> ids = stored.keys(); ids.hasNext();) {
            JSONObject note = stored.optJSONObject(ids.next());
            if (note != null && (number == 0 || note.optInt("page") == number)) notes.add(note);
        }
        notes.sort((first, second) -> Integer.compare(first.optInt("page"), second.optInt("page")));
        return notes;
    }

    private void showAnnotations(boolean bookmarks) {
        List<String> labels = new ArrayList<>();
        List<Runnable> actions = new ArrayList<>();
        for (StudyLibrary.Document item : collection) {
            if (bookmarks) {
                JSONObject stored = item.state.optJSONObject("bookmarks");
                List<Integer> pages = new ArrayList<>();
                for (Iterator<String> ids = stored.keys(); ids.hasNext();) {
                    try {
                        pages.add(Integer.parseInt(ids.next()));
                    } catch (NumberFormatException error) {
                        Log.w("Folio", "Ignored an invalid bookmark page", error);
                    }
                }
                java.util.Collections.sort(pages);
                for (int page : pages) {
                    JSONArray bookmark = stored.optJSONArray(String.valueOf(page));
                    if (bookmark == null) continue;
                    labels.add(bookmark.optString(0) + "\n" + item.title + " · Page " + page);
                    actions.add(() -> openWithRewind(item, page));
                }
            } else {
                for (JSONObject note : notesForPage(item, 0)) {
                    String body = note.optString("body");
                    String summary = body.isEmpty() ? note.optString("quote", "Page note") : body;
                    int page = note.optInt("page", 1);
                    labels.add(summary + "\n" + item.title + " · Page " + page);
                    actions.add(() -> openWithRewind(item, page));
                }
            }
        }
        String title = bookmarks ? "Bookmarks" : "All notes";
        AlertDialog.Builder list = dialog().setTitle(title).setNegativeButton("Close", null);
        if (labels.isEmpty()) list.setMessage(bookmarks ? "No bookmarks yet." : "No notes yet.");
        else list.setItems(labels.toArray(new String[0]), (ignored, which) -> actions.get(which).run());
        list.show();
    }

    private LinearLayout bookmarkCard(JSONArray bookmark, int number) {
        LinearLayout label = card("raised", 12, 12);
        label.addView(style.text("Bookmarked", 12, "aux", true));
        addSpaced(label, style.text(bookmark.optString(0), 15, "ink", true), 5);
        if (!bookmark.optString(1).isEmpty()) {
            addSpaced(label, style.text(bookmark.optString(1), 14, "muted", false), 6);
        }
        label.setFocusable(true);
        label.setOnClickListener(view -> editBookmark(number));
        return label;
    }

    private void addReaderDock() {
        LinearLayout footer = column();
        progressText = text("", 12);
        progressText.setGravity(Gravity.CENTER);
        footer.addView(progressText);
        readingProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        readingProgress.setMax(pageCount);
        readingProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(style.color("bar")));
        readingProgress.setContentDescription("Deck reading progress");
        footer.addView(readingProgress, new LinearLayout.LayoutParams(-1, dp(3)));
        LinearLayout actions = new LinearLayout(this);
        markRead = button("Mark read", () -> {
            changeState(() -> StudyLibrary.toggleRead(document, currentPage));
            updateReaderControls();
        });
        addDockAction(actions, markRead);
        addDockAction(actions, button("Bookmark", () -> editBookmark(currentPage)));
        addDockAction(actions, button("Add note", () -> editNote(currentPage, null)));
        addSpaced(footer, actions, 5);
        footer.setBackground(style.surface("surface", "line", 16));
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-1, -2);
        layout.setMargins(dp(10), 0, dp(10), dp(8));
        root.addView(footer, layout);
    }

    private void updateReaderControls() {
        if (pageIndicator == null) return;
        pageIndicator.setText(currentPage + " / " + pageCount);
        pageIndicator.setContentDescription("Page " + currentPage + " of " + pageCount + ". Jump to page");
        int read = document.state.optJSONArray("read").length();
        progressText.setText(read + " of " + pageCount + " pages read");
        readingProgress.setProgress(read);
        markRead.setText(StudyLibrary.isRead(document, currentPage) ? "Read ✓" : "Mark read");
    }

    private void refreshPageAnnotations() {
        if (pageAdapter != null) pageAdapter.notifyDataSetChanged();
    }

    private void addDockAction(LinearLayout row, Button button) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, -2, 1);
        params.setMarginEnd(dp(4));
        row.addView(button, params);
    }

    private LinearLayout tourCard() {
        String[] titles = {"Move through slides", "Track reading progress", "Keep bookmarks and notes"};
        String[] steps = {
                "Scroll to move through pages. Tap Decks to switch between the sample PDFs.",
                "Tap Mark read to record this page. The bar shows how much of the deck you’ve read.",
                "Bookmark a slide or add a page note. Open Reader options to see them again."
        };
        LinearLayout tour = card("raised", 12, 14);
        tour.addView(style.text(titles[tourStep], 16, "ink", true));
        addSpaced(tour, style.text(steps[tourStep], 14, "muted", false), 6);
        boolean last = tourStep == steps.length - 1;
        addSpaced(tour, style.button(last ? "Finish tour" : "Next step", true, () -> {
            tourStep = last ? -1 : tourStep + 1;
            showReader(currentPage);
        }), 12);
        return tour;
    }

    @Override public void onBackPressed() {
        if (document != null) showLibrary();
        else super.onBackPressed();
    }

    private EditText field(String hint, String value, int maxLength) {
        EditText input = new EditText(this);
        input.setHint(hint);
        input.setText(value);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLength)});
        return input;
    }

    private void editBookmark(int number) {
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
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
                    refreshPageAnnotations();
                });
        if (old != null) dialog.setNeutralButton("Remove", (ignored, which) -> {
            changeState(() -> bookmarks.remove(key));
            refreshPageAnnotations();
        });
        dialog.show();
    }

    private void showDiagram(int page, JSONObject note) {
        String prefix = "data:image/jpeg;base64,";
        String image = note.optString("image");
        if (!image.startsWith(prefix)) {
            showError(new IOException("The diagram couldn’t be opened."));
            return;
        }
        try {
            byte[] encoded = android.util.Base64.decode(image.substring(prefix.length()), android.util.Base64.DEFAULT);
            android.graphics.BitmapFactory.Options options = new android.graphics.BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            android.graphics.BitmapFactory.decodeByteArray(encoded, 0, encoded.length, options);
            if (options.outWidth <= 0 || options.outHeight <= 0) throw new IOException("The diagram couldn’t be opened.");
            options.inJustDecodeBounds = false;
            options.inSampleSize = 1;
            while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > 1600) {
                options.inSampleSize *= 2;
            }
            android.graphics.Bitmap bitmap = android.graphics.BitmapFactory.decodeByteArray(encoded, 0, encoded.length, options);
            if (bitmap == null) throw new IOException("The diagram couldn’t be opened.");
            ImageView preview = new ImageView(this);
            preview.setImageBitmap(bitmap);
            preview.setAdjustViewBounds(true);
            preview.setMaxHeight(dp(420));
            preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
            preview.setContentDescription("Captured diagram");
            LinearLayout content = column();
            content.addView(preview, new LinearLayout.LayoutParams(-1, -2));
            String body = note.optString("body");
            if (!body.isEmpty()) addSpaced(content, text(body, 14), 8);
            dialog().setTitle("Diagram capture").setView(content).setNegativeButton("Done", null)
                    .setNeutralButton("Edit note", (ignored, which) -> editNote(page, note)).show();
        } catch (IllegalArgumentException | IOException error) {
            showError(error);
        }
    }

    private void editNote(int number, JSONObject existing) {
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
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
                    refreshPageAnnotations();
                });
        if (existing != null) dialog.setNeutralButton("Remove", (ignored, which) -> {
            changeState(() -> document.state.getJSONObject("notes").remove(existing.getString("id")));
            refreshPageAnnotations();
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
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
        try {
            change.run();
            readingLibrary.save(document);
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
