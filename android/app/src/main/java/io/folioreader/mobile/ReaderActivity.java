package io.folioreader.mobile;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.PointF;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.provider.DocumentsContract;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.SpannableString;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.text.style.ForegroundColorSpan;
import android.util.Log;
import android.view.Gravity;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.PopupWindow;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.AbsListView;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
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
import java.util.function.BooleanSupplier;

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
    private PdfDeckSequence readingSequence;
    private int currentPosition;
    private int focusedPosition = -1;
    private StudyLibrary readingLibrary;
    private PdfScrollAdapter pageAdapter;
    private ListView pageList;
    private FrameLayout readerPane;
    private FrameLayout deckDrawer;
    private PopupWindow readerPopup;
    private ReaderChrome chrome;
    private Button bookmarkAction;
    private Button readerOptions;
    private TextView deckTitle;
    private Button pageIndicator;
    private TextView progressText;
    private ProgressBar readingProgress;
    private boolean drawActive;
    private String drawTool = "pen", drawInk = "lime";
    private LinearLayout drawBar;
    private Button undoInk;
    private Button nativeDrawToggle;
    private PopupWindow brushHudPopup;
    private final android.os.Handler positionHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable saveReadingPosition = this::persistReadingPosition;
    private BooleanSupplier saveOpenNote;
    private boolean readingOnly;
    private float zoom = 1;
    private int horizontalOffset;
    private StudyLibrary.Document rewindDocument;
    private int rewindPage;
    private volatile int renderRequest;
    private boolean busy;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("appearance", MODE_PRIVATE);
        applyStyle();
        zoom = ReaderSettings.ZOOM_VALUES[ReaderSettings.defaultZoomIndex(settings)];
        Bundle session = state == null ? sessionAfterUpdate() : state;
        initialize(session == null ? null : session.getString("document"),
                session == null ? null : session.getStringArrayList("collection"));
    }

    private Bundle sessionAfterUpdate() {
        try {
            long installed = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            long previous = settings.getLong("readerInstallTime", installed);
            settings.edit().putLong("readerInstallTime", installed).apply();
            String last = settings.getString("updateSessionDocument", null);
            if (previous == installed || last == null) return null;
            Bundle session = new Bundle();
            session.putString("document", last);
            JSONArray stored = new JSONArray(settings.getString("updateSessionDecks", "[]"));
            ArrayList<String> decks = new ArrayList<>();
            for (int i = 0; i < stored.length(); i++) decks.add(stored.getString(i));
            session.putStringArrayList("collection", decks);
            return session;
        } catch (Exception error) {
            Log.w("Folio", "Could not check the previous reader session", error);
            return null;
        }
    }

    private void rememberReaderForUpdate() {
        if (document == null || demo) return;
        JSONArray decks = new JSONArray();
        for (StudyLibrary.Document item : collection) decks.put(item.id);
        settings.edit().putString("updateSessionDocument", document.id)
                .putString("updateSessionDecks", decks.toString()).apply();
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
        if (saveOpenNote != null) saveOpenNote.getAsBoolean();
        rememberReaderForUpdate();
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
        if (readerPopup != null) readerPopup.dismiss();
        readerPopup = null;
        deckDrawer = null;
        readerPane = null;
        if (pageAdapter != null) pageAdapter.close();
        pageAdapter = null;
        pageList = null;
        pageIndicator = null;
        bookmarkAction = null;
        readerOptions = null;
        drawBar = null;
        undoInk = null;
        nativeDrawToggle = null;
        deckTitle = null;
        progressText = null;
        readingProgress = null;
        dismissBrushHud();
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(style.color("bg"));
        setContentView(root);
    }

    private void showLibrary() {
        rememberReaderForUpdate();
        persistReadingPosition();
        renderRequest++;
        document = null;
        demo = false;
        tourStep = -1;
        collection = new ArrayList<>();
        readingSequence = null;
        rewindDocument = null;
        readingOnly = false;
        horizontalOffset = 0;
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
        return style.dialog();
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
        persistReadingPosition();
        readingSequence = null;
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
        PdfDeckSequence.Deck deck = readingSequence == null ? null : readingSequence.forDocument(selected);
        if (deck != null && pageList != null) {
            persistReadingPosition();
            focusedPosition = PdfDeckSequence.position(deck, page);
            pageList.setSelectionFromTop(focusedPosition, 0);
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
        List<StudyLibrary.Document> documents = new ArrayList<>(collection);
        int request = ++renderRequest;
        screen();
        if (!readingOnly) addHeader();
        root.addView(text("Opening decks…", 15));
        worker.execute(() -> {
            PdfDeckSequence sequence = new PdfDeckSequence();
            int skipped = 0;
            for (StudyLibrary.Document item : documents) {
                if (request != renderRequest || Thread.currentThread().isInterrupted()) return;
                java.io.File file = activeLibrary.pdf(item.id);
                try (PdfRenderer reader = StudyLibrary.openPdf(file)) {
                    float[] ratios = new float[reader.getPageCount()];
                    if (ratios.length == 0) throw new IOException("This PDF is empty.");
                    for (int i = 0; i < ratios.length; i++) {
                        if (request != renderRequest || Thread.currentThread().isInterrupted()) return;
                        try (PdfRenderer.Page page = reader.openPage(i)) {
                            ratios[i] = (float) page.getHeight() / page.getWidth();
                        }
                    }
                    sequence.add(item, file, ratios);
                } catch (Exception error) {
                    skipped++;
                    Log.w("Folio", "Could not open deck", error);
                }
            }
            int unavailable = skipped;
            runOnUiThread(() -> {
                if (request != renderRequest || isDestroyed()) return;
                if (sequence.count() == 0) {
                    showLibrary();
                    showError(new IOException("None of these PDFs could be opened."));
                    return;
                }
                readingSequence = sequence;
                readingLibrary = activeLibrary;
                if (sequence.forDocument(selected) == null) {
                    document = sequence.at(0).document;
                    showReader(document.state.optInt("position", 1));
                } else {
                    showReader(requested);
                }
                if (unavailable > 0) Toast.makeText(this, unavailable + " unreadable deck(s) skipped.",
                        Toast.LENGTH_LONG).show();
            });
        });
    }

    private void showReader(int number) {
        persistReadingPosition();
        PdfDeckSequence.Deck deck = readingSequence.forDocument(document);
        if (deck == null) return;
        screen();
        currentPosition = PdfDeckSequence.position(deck, number);
        focusedPosition = currentPosition;
        currentPage = currentPosition - deck.first + 1;
        pageCount = deck.count();
        chrome = new ReaderChrome(style);
        if (!readingOnly) addHeader();
        ListView list = new ZoomListView(this, zoom, this::pinchZoom, this::panReader);
        list.setDivider(null);
        list.setSelector(new android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT));
        list.setPadding(dp(6), dp(4), dp(6), dp(4));
        list.setClipToPadding(false);
        PdfScrollAdapter adapter = new PdfScrollAdapter(this, worker, readingSequence, zoom,
                dp(12), this::layoutPage);
        pageAdapter = adapter;
        pageList = list;
        list.setAdapter(adapter);
        list.setSelectionFromTop(currentPosition, 0);
        readerPane = new FrameLayout(this);
        readerPane.addView(list, new FrameLayout.LayoutParams(-1, -1));
        root.addView(readerPane, new LinearLayout.LayoutParams(-1, 0, 1));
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
                if (pageList != list) return;
                if (state == SCROLL_STATE_TOUCH_SCROLL) focusedPosition = -1;
                if (state == SCROLL_STATE_IDLE) persistReadingPosition();
            }

            @Override public void onScroll(AbsListView ignored, int first, int visible, int total) {
                if (pageList != list || visible == 0 || list.getHeight() == 0) return;
                int active = first;
                if (focusedPosition >= first && focusedPosition < first + visible) {
                    active = focusedPosition;
                } else if (!list.canScrollVertically(1) && list.canScrollVertically(-1)) {
                    active = first + visible - 1;
                } else {
                    int focusY = list.getPaddingTop() + dp(24);
                    for (int index = 0; index < list.getChildCount(); index++) {
                        if (list.getChildAt(index).getTop() > focusY) break;
                        active = first + index;
                    }
                }
                selectVisiblePage(active);
                adapter.renderNear(list);
            }
        });
        list.addOnLayoutChangeListener((view, left, top, right, bottom, previousLeft, previousTop, previousRight, previousBottom) -> {
            if (pageList == list && bottom > top) {
                horizontalOffset = adapter.setHorizontalOffset(list, horizontalOffset);
                adapter.renderNear(list);
            }
        });
        list.post(() -> {
            if (pageList == list) adapter.renderNear(list);
        });
        updateReaderControls();
    }

    private void selectVisiblePage(int position) {
        if (position == currentPosition) return;
        PdfDeckSequence.Deck visibleDeck = readingSequence.at(position);
        if (document != visibleDeck.document) persistReadingPosition();
        document = visibleDeck.document;
        currentPosition = position;
        currentPage = position - visibleDeck.first + 1;
        pageCount = visibleDeck.count();
        updateReaderControls();
        positionHandler.removeCallbacks(saveReadingPosition);
        positionHandler.postDelayed(saveReadingPosition, 350);
    }

    private void panReader(int distance) {
        if (pageList != null && pageAdapter != null) {
            horizontalOffset = pageAdapter.setHorizontalOffset(pageList, horizontalOffset + distance);
        }
    }

    private void pinchZoom(float newZoom, float focusX, float focusY) {
        ListView list = pageList;
        PdfScrollAdapter adapter = pageAdapter;
        if (list == null || adapter == null) return;
        int first = list.getFirstVisiblePosition();
        int index = 0;
        for (int i = 0; i < list.getChildCount(); i++) {
            if (list.getChildAt(i).getTop() > focusY) break;
            index = i;
        }
        View anchor = list.getChildAt(index);
        float scale = newZoom / zoom;
        zoom = newZoom;
        if (anchor == null) {
            adapter.setZoom(zoom);
            return;
        }
        int position = first + index;
        int top = Math.round(focusY - (focusY - anchor.getTop()) * scale) - list.getPaddingTop();
        float localFocus = focusX - list.getPaddingLeft();
        int x = Math.round((horizontalOffset + localFocus) * scale - localFocus);
        adapter.setZoom(zoom);
        horizontalOffset = adapter.setHorizontalOffset(list, x);
        list.setSelectionFromTop(position, top);
        list.post(() -> {
            if (pageList != list) return;

            adapter.renderNear(list);
        });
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

    private View layoutPage(PdfDeckSequence.Deck deck, int number, PdfPageView page, View viewport) {
        StudyLibrary.Document item = deck.document;
        LinearLayout row = style.column();
        row.setPadding(0, 0, 0, dp(5));
        if (!readingOnly && number == 1 && readingSequence.decks().size() > 1) {
            TextView heading = text(deckName(item.title), 12);
            heading.setTextColor(style.color("muted"));
            heading.setMaxLines(2);
            heading.setEllipsize(TextUtils.TruncateAt.END);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                heading.setAccessibilityHeading(true);
            }
            row.addView(heading);
        }
        JSONArray bookmark = item.state.optJSONObject("bookmarks").optJSONArray(String.valueOf(number));
        List<JSONObject> notes = notesForPage(item, number);
        page.setNotes(notes);
        page.setLightMode(style.light);
        if (drawActive && !readingOnly) {
            String tool = drawTool, ink = drawInk;
            boolean objectEraser = settings.getBoolean("objectEraser", false);
            boolean eraseHighlights = settings.getBoolean("eraseTextHighlights", true);
            page.eraserOptions(objectEraser, eraseHighlights);
            page.drawing(settings.getBoolean("handsDrawing", true), tool, ink, () -> brushSize(tool),
                    (points, size) -> finishDrawing(deck, number, tool, ink, points, size),
                    "eraser".equals(tool) && objectEraser
                            ? (points, size) -> previewErasure(notes, deck.ratios[number - 1], points, size)
                            : null);
        } else {
            page.eraserOptions(false, true);
            page.drawing(false, null, null, null, null, null);
        }
        page.setOnClickListener(view -> {
            focusedPosition = PdfDeckSequence.position(deck, number);
            selectVisiblePage(focusedPosition);
        });
        boolean hasMargin = !readingOnly && bookmark != null
                && getResources().getConfiguration().screenWidthDp >= 650;
        if (hasMargin) {
            LinearLayout spread = new LinearLayout(this);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(dp(168), -2);
            params.setMarginEnd(dp(10));
            spread.addView(bookmarkCard(item, bookmark, number), params);
            spread.addView(viewport, new LinearLayout.LayoutParams(0, -2, 1));
            row.addView(spread);
        } else {
            row.addView(viewport, new LinearLayout.LayoutParams(-1, -2));
        }
        if (readingOnly) return row;
        addSpaced(row, slideCaption(deck, number), 4);
        if (bookmark != null && !hasMargin) addSpaced(row, bookmarkCard(item, bookmark, number), 6);
        for (JSONObject note : notes) {
            boolean diagram = note.has("image");
            if (showInNotes(note)) {
                String body = note.optString("body");
                String title = body.isEmpty() ? (diagram ? "Diagram capture" :
                        note.optBoolean("annotate") ? "Page note" : "Highlight") : body;
                addSpaced(row, recentCard(title, note.optString("quote"),
                        () -> { if (diagram) showDiagram(item, number, note); else editNote(item, number, note); }), 6);
            }
        }
        return row;
    }

    private LinearLayout slideCaption(PdfDeckSequence.Deck deck, int number) {
        StudyLibrary.Document item = deck.document;
        boolean marked = StudyLibrary.isRead(item, number);
        LinearLayout caption = new LinearLayout(this);
        caption.setGravity(Gravity.CENTER_VERTICAL);
        caption.setPadding(dp(2), dp(2), dp(2), 0);
        TextView pageLabel = style.text("Page " + number + " / " + deck.count(), 11, "muted", false);
        caption.addView(pageLabel, new LinearLayout.LayoutParams(0, -2, 1));
        if (marked) {
            TextView readLabel = style.text("Read", 11, "muted", false);
            readLabel.setPadding(0, 0, dp(6), 0);
            caption.addView(readLabel);
        }
        Button toggle = new Button(this);
        toggle.setText("✓");
        toggle.setTextSize(11);
        toggle.setAllCaps(false);
        toggle.setMinWidth(0);
        toggle.setMinimumWidth(0);
        toggle.setMinHeight(0);
        toggle.setMinimumHeight(0);
        toggle.setPadding(0, 0, 0, 0);
        toggle.setTextColor(style.color(marked ? "aux" : "muted"));
        toggle.setBackground(style.surface("surface", marked ? "aux" : "line", 7));
        toggle.setContentDescription((marked ? "Mark page " + number + " unread" : "Mark page " + number + " read"));
        toggle.setTooltipText(marked ? "Mark page unread" : "Mark page read");
        toggle.setOnClickListener(view -> {
            changeState(item, () -> StudyLibrary.toggleRead(item, number));
            refreshPageAnnotations();
        });
        caption.addView(toggle, new LinearLayout.LayoutParams(dp(26), dp(26)));
        return caption;
    }

    private String deckName(String title) {
        String shortTitle = title.replaceFirst("(?i)(?:\\.pptx?)?\\.pdf$", "").replaceAll("_+", " ").trim();
        return shortTitle.isEmpty() ? title : shortTitle;
    }

    private void showDecks() {
        if (readerPane == null) return;
        if (deckDrawer != null) {
            closeDecks();
            return;
        }
        List<ReaderChrome.Entry> entries = new ArrayList<>();
        for (PdfDeckSequence.Deck deck : readingSequence.decks()) {
            StudyLibrary.Document item = deck.document;
            int read = pagesRead(deck);
            entries.add(new ReaderChrome.Entry(deckName(item.title), read + " / " + deck.count() + " read",
                    item == document, () -> {
                        if (item != document) openWithRewind(item, item.state.optInt("position", 1));
                        else open(item, currentPage);
                    }));
        }
        pageList.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        deckDrawer = chrome.drawer(readerPane, entries, this::closeDecks);
    }

    private void closeDecks() {
        if (deckDrawer == null) return;
        readerPane.removeView(deckDrawer);
        deckDrawer = null;
        pageList.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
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
        List<ReaderChrome.Entry> actions = new ArrayList<>();
        if (getResources().getConfiguration().screenWidthDp < 650) {
            actions.add(new ReaderChrome.Entry("Draw", "", drawActive, this::toggleDrawing));
        }
        actions.add(new ReaderChrome.Entry("All notes", "", false, () -> showAnnotations(false)));
        actions.add(new ReaderChrome.Entry("Zoom", Math.round(zoom * 100) + "%", false, this::chooseZoom));
        actions.add(new ReaderChrome.Entry("Hide reader controls", "", false, () -> {
            drawActive = false;
            readingOnly = true;
            showReader(currentPage);
        }));
        if (rewindDocument != null) actions.add(new ReaderChrome.Entry("Rewind me", "", false,
                () -> openWithRewind(rewindDocument, rewindPage)));
        showReaderPopup(readerOptions, "Reader options", actions);
    }

    private void showReaderPopup(View anchor, String title, List<ReaderChrome.Entry> entries) {
        closeDecks();
        if (readerPopup != null) readerPopup.dismiss();
        readerPopup = chrome.popup(anchor, title, entries);
    }

    private void chooseZoom() {
        List<ReaderChrome.Entry> options = new ArrayList<>();
        for (int i = 0; i < ReaderSettings.ZOOM_VALUES.length; i++) {
            float amount = ReaderSettings.ZOOM_VALUES[i];
            options.add(new ReaderChrome.Entry(ReaderSettings.ZOOM_LABELS[i], "", amount == zoom, () -> {
                zoom = amount;
                showReader(currentPage);
            }));
        }
        showReaderPopup(readerOptions, "Zoom", options);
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
        List<ReaderChrome.Entry> entries = new ArrayList<>();
        if (bookmarks) {
            StudyLibrary.Document item = document;
            int page = currentPage;
            boolean saved = item.state.optJSONObject("bookmarks").has(String.valueOf(page));
            entries.add(new ReaderChrome.Entry(saved ? "Edit bookmark" : "Bookmark this page", "",
                    false, () -> editBookmark(item, page)));
        }
        for (PdfDeckSequence.Deck deck : readingSequence.decks()) {
            StudyLibrary.Document item = deck.document;
            String name = deckName(item.title);
            if (bookmarks) {
                JSONObject stored = item.state.optJSONObject("bookmarks");
                for (int page = 1; page <= deck.count(); page++) {
                    JSONArray bookmark = stored.optJSONArray(String.valueOf(page));
                    if (bookmark == null) continue;
                    int target = page;
                    entries.add(new ReaderChrome.Entry(bookmark.optString(0, "Page " + page),
                            name + "  ·  Page " + page, item == document && page == currentPage,
                            () -> openWithRewind(item, target)));
                }
            } else {
                for (JSONObject note : notesForPage(item, 0)) {
                    if (!showInNotes(note)) continue;
                    int page = note.optInt("page", 1);
                    if (page > deck.count()) continue;
                    String body = note.optString("body");
                    String summary = body.isEmpty() ? note.optString("quote") : body;
                    if (summary.isEmpty()) summary = note.has("image") ? "Diagram capture" : "Page note";
                    entries.add(new ReaderChrome.Entry(summary, name + "  ·  Page " + page,
                            item == document && page == currentPage, () -> openWithRewind(item, page)));
                }
            }
        }
        if (entries.isEmpty()) entries.add(new ReaderChrome.Entry("No notes yet", "", false, null));
        showReaderPopup(bookmarks ? bookmarkAction : readerOptions, bookmarks ? "Bookmarks" : "All notes", entries);
    }

    private LinearLayout bookmarkCard(StudyLibrary.Document item, JSONArray bookmark, int number) {
        LinearLayout label = card("raised", 12, 12);
        label.addView(style.text("Bookmarked", 12, "aux", true));
        addSpaced(label, style.text(bookmark.optString(0), 15, "ink", true), 5);
        if (!bookmark.optString(1).isEmpty()) {
            addSpaced(label, style.text(bookmark.optString(1), 14, "muted", false), 6);
        }
        label.setFocusable(true);
        label.setOnClickListener(view -> editBookmark(item, number));
        return label;
    }

    private void configureDrawing() {
        dismissBrushHud();
        if (drawBar == null || !(pageList instanceof ZoomListView)) return;
        drawBar.setVisibility(drawActive ? View.VISIBLE : View.GONE);
        if (nativeDrawToggle != null) nativeDrawToggle.setText(drawActive ? "Close Draw" : "Draw");
        if (drawActive) buildDrawBar();
        ((ZoomListView) pageList).setDrawInput(drawActive, settings.getBoolean("handsDrawing", true));
        refreshPageAnnotations();
    }

    private void toggleDrawing() {
        drawActive = !drawActive;
        configureDrawing();
    }

    private void buildDrawBar() {
        drawBar.removeAllViews();
        LinearLayout tools = new LinearLayout(this);
        addDrawTool(tools, "pen", "Pen", R.drawable.ic_draw_pen);
        addDrawTool(tools, "highlighter", "Highlighter", R.drawable.ic_draw_marker);
        addDrawTool(tools, "text", "Highlight text", R.drawable.ic_draw_text);
        addDrawTool(tools, "eraser", "Eraser", R.drawable.ic_draw_eraser);
        String tool = drawTool;
        BrushSizeSlider size = new BrushSizeSlider(style);
        size.setMin(1);
        size.setMax(64);
        size.setEnabled(!"text".equals(tool));
        size.setProgress(brushSize(tool));
        size.setContentDescription("Brush size");
        size.setTooltipText("Brush size");

        EditText exact = field("", String.valueOf(size.getProgress()), 2);
        exact.setInputType(InputType.TYPE_CLASS_NUMBER);
        exact.setImeOptions(EditorInfo.IME_ACTION_DONE);
        exact.setSingleLine();
        exact.setSelectAllOnFocus(true);
        exact.setGravity(Gravity.CENTER);
        exact.setTextSize(12);
        exact.setContentDescription("Exact brush size");
        exact.setTooltipText("Type an exact brush size");
        exact.setEnabled(size.isEnabled());

        Runnable applyExactSize = () -> {
            int value = size.getProgress();
            String entered = exact.getText().toString();
            if (!entered.isEmpty()) {
                try { value = Math.max(size.getMin(), Math.min(size.getMax(), Integer.parseInt(entered))); }
                catch (NumberFormatException ignored) {}
            }
            if (value != size.getProgress()) {
                size.setProgress(value);
                settings.edit().putInt("drawSize_" + tool, value).apply();
            }
            exact.setText(String.valueOf(value));
        };
        exact.setOnFocusChangeListener((view, focused) -> {
            if (!focused) applyExactSize.run();
        });
        exact.setOnEditorActionListener((view, action, event) -> {
            if (action != EditorInfo.IME_ACTION_DONE) return false;
            finishBrushValueEdit(exact);
            return true;
        });
        TextView[] hudLabel = new TextView[1];
        View[] hudDot = new View[1];
        size.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar, int value, boolean user) {
                if (!user) return;
                settings.edit().putInt("drawSize_" + tool, value).apply();
                exact.setText(String.valueOf(value));
                updateBrushHud(hudDot[0], hudLabel[0], value);
            }
            @Override public void onStartTrackingTouch(SeekBar bar) {
                if (exact.hasFocus()) finishBrushValueEdit(exact);
                showBrushHud(bar, hudDot, hudLabel, bar.getProgress());
            }
            @Override public void onStopTrackingTouch(SeekBar bar) {
                dismissBrushHud();
            }
        });
        tools.addView(size, new LinearLayout.LayoutParams(0, dp(48), 2));
        tools.addView(exact, new LinearLayout.LayoutParams(dp(40), dp(48)));
        drawBar.addView(tools);

        LinearLayout actions = new LinearLayout(this);
        actions.setGravity(Gravity.CENTER_VERTICAL);
        String[][] colors = {{"lime", "Lime", "Indigo"}, {"violet", "Violet", "Leaf green"},
                {"aqua", "Aqua", "Brick red"}, {"amber", "Amber", "Cobalt"}};
        for (String[] color : colors) {
            ImageButton swatch = new ImageButton(this);
            boolean selected = drawInk.equals(color[0]);
            String name = color[style.light ? 2 : 1];
            swatch.setContentDescription(name + (selected ? ", selected" : ""));
            swatch.setTooltipText(name);
            swatch.setBackground(style.surface("surface", null, 8));
            android.graphics.drawable.GradientDrawable circle = new android.graphics.drawable.GradientDrawable();
            circle.setShape(android.graphics.drawable.GradientDrawable.OVAL);
            circle.setSize(dp(23), dp(23));
            circle.setColor(SlideInk.color(color[0], style.light));
            if (selected) circle.setStroke(dp(2), style.color("ink"));
            swatch.setImageDrawable(circle);
            swatch.setOnClickListener(view -> {
                drawInk = color[0];
                configureDrawing();
            });
            actions.addView(swatch, new LinearLayout.LayoutParams(0, dp(48), 1));
        }
        undoInk = chrome.action("Undo", this::undoDrawing);
        undoInk.setContentDescription("Undo drawing on this slide");
        addDockAction(actions, undoInk);
        Button drawSettings = chrome.action("⚙", this::showDrawingSettings);
        drawSettings.setContentDescription("Draw settings");
        addDockAction(actions, drawSettings);
        if (nativeDrawToggle == null) {
            Button close = chrome.action("Close", this::toggleDrawing);
            close.setContentDescription("Close Draw");
            addDockAction(actions, close);
        }
        drawBar.addView(actions);
    }

    private void finishBrushValueEdit(EditText exact) {
        InputMethodManager keyboard = getSystemService(InputMethodManager.class);
        if (keyboard != null) keyboard.hideSoftInputFromWindow(exact.getWindowToken(), 0);
        exact.clearFocus();
    }

    private void showBrushHud(SeekBar anchor, View[] dotRef, TextView[] labelRef, int value) {
        dismissBrushHud();
        LinearLayout pill = new LinearLayout(this);
        pill.setGravity(Gravity.CENTER_VERTICAL);
        pill.setPadding(dp(12), dp(8), dp(12), dp(8));
        pill.setBackground(style.surface("surface", "aux", 24));
        pill.setElevation(dp(8));
        View dot = new View(this);
        android.graphics.drawable.GradientDrawable circle = new android.graphics.drawable.GradientDrawable();
        circle.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        circle.setColor(style.color("aux"));
        dot.setBackground(circle);
        pill.addView(dot, new LinearLayout.LayoutParams(dp(8), dp(8)));
        TextView text = style.text(value + " px", 13, "ink", true);
        text.setPadding(dp(8), 0, 0, 0);
        pill.addView(text);
        dotRef[0] = dot;
        labelRef[0] = text;
        updateBrushHud(dot, text, value);
        pill.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
        PopupWindow popup = new PopupWindow(pill, -2, -2, false);
        popup.setTouchable(false);
        popup.setOutsideTouchable(false);
        int xOff = Math.max(0, (anchor.getWidth() - pill.getMeasuredWidth()) / 2);
        int yOff = -anchor.getHeight() - pill.getMeasuredHeight() - dp(8);
        popup.showAsDropDown(anchor, xOff, yOff);
        brushHudPopup = popup;
    }

    private void updateBrushHud(View dot, TextView label, int value) {
        if (label != null) label.setText(value + " px");
        if (dot != null && dot.getLayoutParams() != null) {
            int size = Math.max(dp(5), Math.min(dp(20), dp(Math.round(4 + value * 0.25f))));
            dot.getLayoutParams().width = size;
            dot.getLayoutParams().height = size;
            dot.requestLayout();
        }
    }

    private void dismissBrushHud() {
        if (brushHudPopup != null) {
            try { brushHudPopup.dismiss(); } catch (Exception ignored) {}
            brushHudPopup = null;
        }
    }

    private int brushSize(String tool) {
        return settings.getInt("drawSize_" + tool, SlideInk.defaultSize(tool));
    }

    private void addDrawTool(LinearLayout tools, String tool, String label, int drawable) {
        ImageButton button = new ImageButton(this);
        boolean selected = drawTool.equals(tool);
        button.setImageResource(drawable);
        button.setColorFilter(style.color(selected ? "accent-ink" : "ink"));
        button.setBackground(style.surface(selected ? "accent" : "surface", null, 8));
        button.setContentDescription(label);
        button.setTooltipText(label);
        button.setSelected(selected);
        button.setOnClickListener(view -> {
            drawTool = tool;
            configureDrawing();
        });
        tools.addView(button, new LinearLayout.LayoutParams(0, dp(48), 1));
    }

    private void showDrawingSettings() {
        LinearLayout content = column();
        content.setPadding(dp(16), 0, dp(16), dp(8));
        addDrawingSwitch(content, "Hands drawing", "handsDrawing", true);
        addSpaced(content, style.text("A stylus can always draw.", 12, "muted", false), 3);
        addDrawingSwitch(content, "Erase text highlights", "eraseTextHighlights", true);
        addDrawingSwitch(content, "Save new text highlights in Notes", "highlightsInNotes", false);
        addDrawingSwitch(content, "Object eraser", "objectEraser", false);
        addSpaced(content, style.text("Turn off to erase only the part of a stroke you touch.", 12, "muted", false), 4);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(content);
        AlertDialog panel = dialog().setTitle("Draw settings").setView(scroll)
                .setPositiveButton("Done", null).show();
        if (panel.getWindow() != null && getResources().getConfiguration().screenWidthDp < 650) {
            panel.getWindow().setGravity(Gravity.BOTTOM);
            panel.getWindow().setLayout(-1, -2);
        }
    }

    private void addDrawingSwitch(LinearLayout content, String title, String key, boolean fallback) {
        Switch toggle = new Switch(this);
        toggle.setText(title);
        toggle.setTextColor(style.color("ink"));
        toggle.setMinimumHeight(dp(48));
        toggle.setChecked(settings.getBoolean(key, fallback));
        toggle.setOnCheckedChangeListener((view, checked) -> {
            settings.edit().putBoolean(key, checked).apply();
            if ("highlightsInNotes".equals(key)) refreshPageAnnotations();
            else configureDrawing();
        });
        content.addView(toggle);
    }

    private boolean showInNotes(JSONObject note) {
        if (note.has("stroke")) return false;
        if (note.has("image") || note.optBoolean("annotate") || !note.optString("body").isEmpty()) return true;
        return note.has("showInNotes")
                ? note.optBoolean("showInNotes")
                : settings.getBoolean("highlightsInNotes", false);
    }

    private JSONObject latestDrawing() {
        if (document == null) return null;
        JSONObject latest = null;
        for (JSONObject note : notesForPage(document, currentPage)) {
            JSONArray rects = note.optJSONArray("rects");
            if (note.has("stroke") || note.has("ink") && rects != null && rects.length() > 0
                    && !note.optBoolean("annotate") && note.optString("body").isEmpty()) latest = note;
        }
        return latest;
    }

    private void undoDrawing() {
        JSONObject latest = latestDrawing();
        if (latest == null) return;
        try {
            writeNote(document, latest.getString("id"), null);
            refreshPageAnnotations();
        } catch (Exception error) { showError(error); }
    }

    private void finishDrawing(PdfDeckSequence.Deck deck, int page, String tool, String ink, List<PointF> points, int size) {
        focusedPosition = PdfDeckSequence.position(deck, page);
        selectVisiblePage(focusedPosition);
        if ("text".equals(tool)) {
            StudyLibrary source = readingLibrary;
            worker.execute(() -> {
                try {
                    PdfTextSelection.Result match = PdfTextSelection.select(this, deck.file, page,
                            points.get(0), points.get(points.size() - 1));
                    runOnUiThread(() -> {
                        if (isDestroyed() || readingLibrary != source) return;
                        if (match == null) {
                            Toast.makeText(this, "Start on selectable text, or try Highlighter.",
                                    Toast.LENGTH_SHORT).show();
                        } else saveDrawing(deck.document, page, match.quote, match.rects, ink, null);
                    });
                } catch (Exception error) {
                    runOnUiThread(() -> { if (!isDestroyed()) showError(error); });
                }
            });
        } else if ("eraser".equals(tool)) {
            eraseDrawing(deck.document, page, deck.ratios[page - 1], points, size);
        } else {
            try {
                JSONObject stroke = new JSONObject().put("tool", tool).put("ink", ink)
                        .put("points", SlideInk.encode(points)).put("size", size);
                saveDrawing(deck.document, page, "", new JSONArray(), ink, stroke);
            } catch (Exception error) { showError(error); }
        }
    }

    private void saveDrawing(StudyLibrary.Document item, int page, String quote, JSONArray rects,
                             String ink, JSONObject stroke) {
        try {
            String id = UUID.randomUUID().toString();
            JSONObject note = new JSONObject().put("id", id).put("page", page)
                    .put("quote", quote).put("body", "").put("rects", rects)
                    .put("color", "amber").put("annotate", false);
            if (stroke == null) {
                note.put("ink", ink);
                if (!quote.isEmpty()) note.put("showInNotes", settings.getBoolean("highlightsInNotes", false));
            } else note.put("stroke", stroke);
            writeNote(item, id, note);
            refreshPageAnnotations();
        } catch (Exception error) { showError(error); }
    }

    private static final class Erasure {
        final List<JSONObject> visible = new ArrayList<>();
        final List<String> removed = new ArrayList<>();
        final List<JSONObject> updated = new ArrayList<>();
        final List<String> linked = new ArrayList<>();
    }

    private List<JSONObject> previewErasure(List<JSONObject> notes, float aspect, List<PointF> trail, int size) {
        try { return planErasure(notes, aspect, trail, size).visible; }
        catch (Exception error) { return notes; }
    }

    private Erasure planErasure(List<JSONObject> notes, float aspect, List<PointF> trail, int size) throws Exception {
        Erasure plan = new Erasure();
        float radius = size / 2000f;
        SlideInk.EraserTrail erased = SlideInk.eraser(trail, aspect, radius);
        boolean eraseHighlights = settings.getBoolean("eraseTextHighlights", true);
        boolean whole = settings.getBoolean("objectEraser", false);
        JSONObject cut = whole ? null : SlideInk.encodeCut(trail, size);
        List<PointF> sweep = new ArrayList<>();
        if (eraseHighlights) SlideInk.sample(trail, aspect, radius / 2, sweep::add);
        for (JSONObject note : notes) {
            String id = note.getString("id");
            JSONObject stroke = note.optJSONObject("stroke");
            if (stroke == null) {
                JSONArray rects = note.optJSONArray("rects");
                boolean hit = eraseHighlights && !note.has("image") && rects != null && rects.length() > 0
                        && sweep.stream().anyMatch(p -> hitsHighlight(note, p, aspect, radius));
                if (hit && !whole) {
                    JSONObject masked = new JSONObject(note.toString());
                    JSONArray cuts = masked.optJSONArray("highlightCuts");
                    if (cuts == null) cuts = new JSONArray();
                    cuts.put(new JSONObject(cut.toString()));
                    masked.put("highlightCuts", cuts);
                    plan.visible.add(masked);
                    plan.updated.add(masked);
                } else if (hit && (note.optBoolean("annotate") || !note.optString("body").isEmpty())) {
                    plan.linked.add(id);
                    plan.visible.add(note);
                } else if (hit) plan.removed.add(id);
                else plan.visible.add(note);
                continue;
            }
            String strokeType = stroke.optString("tool");
            int width = stroke.optInt("size", SlideInk.defaultSize(strokeType));
            float padding = (width + ("highlighter".equals(strokeType) ? 1.5f : 0f)) / 2000f;
            boolean linear = stroke.optBoolean("linear", false);
            boolean[] hit = {false};
            SlideInk.sample(SlideInk.decode(stroke.optJSONArray("points")), linear, aspect, radius / 2, point -> {
                if (!hit[0] && erased.hits(point, padding)) hit[0] = true;
            });
            if (!hit[0]) {
                plan.visible.add(note);
                continue;
            }
            if (whole) {
                plan.removed.add(id);
                continue;
            }
            JSONObject masked = new JSONObject(note.toString());
            JSONObject maskedStroke = masked.getJSONObject("stroke");
            JSONArray cuts = maskedStroke.optJSONArray("cuts");
            if (cuts == null) cuts = new JSONArray();
            cuts.put(new JSONObject(cut.toString()));
            maskedStroke.put("cuts", cuts);
            plan.visible.add(masked);
            plan.updated.add(masked);
        }
        return plan;
    }

    private void eraseDrawing(StudyLibrary.Document item, int page, float aspect, List<PointF> trail, int size) {
        if (busy) return;
        try {
            Erasure plan = planErasure(notesForPage(item, page), aspect, trail, size);
            if (!plan.removed.isEmpty() || !plan.updated.isEmpty()) {
                JSONObject next = new JSONObject(item.state.getJSONObject("notes").toString());
                for (String id : plan.removed) next.remove(id);
                for (JSONObject changed : plan.updated) next.put(changed.getString("id"), changed);
                writeNotes(item, next);
            }
            List<String> linked = plan.linked;
            if (!linked.isEmpty()) {
                String message = linked.size() == 1
                        ? "Remove the highlight color? Its note will stay on this slide."
                        : "Remove the highlight color? The attached notes will stay on this slide.";
                dialog().setTitle("Highlight with an attached note").setMessage(message)
                        .setNegativeButton("Cancel", null).setPositiveButton("Remove highlight", (ignored, which) -> {
                            try {
                                JSONObject updated = new JSONObject(item.state.getJSONObject("notes").toString());
                                for (String id : linked) {
                                    JSONObject note = updated.optJSONObject(id);
                                    if (note != null) {
                                        note.put("rects", new JSONArray());
                                        note.remove("highlightCuts");
                                    }
                                }
                                writeNotes(item, updated);
                            } catch (Exception error) { showError(error); }
                        }).show();
            }
        } catch (Exception error) { showError(error); }
    }

    private void writeNotes(StudyLibrary.Document item, JSONObject updated) throws Exception {
        if (busy) throw new IOException("Wait for the transfer to finish before editing.");
        JSONObject previous = item.state.getJSONObject("notes");
        item.state.put("notes", updated);
        try {
            readingLibrary.save(item);
        } catch (Exception error) {
            item.state.put("notes", previous);
            throw error;
        }
        refreshPageAnnotations();
    }

    private boolean hitsHighlight(JSONObject note, PointF point, float aspect, float radius) {
        JSONArray rects = note.optJSONArray("rects");
        if (rects == null) return false;
        for (int i = 0; i < rects.length(); i++) {
            JSONArray rect = rects.optJSONArray(i);
            if (rect == null) continue;
            double x = rect.optDouble(0), y = rect.optDouble(1);
            double dx = Math.max(0, Math.max(x - point.x, point.x - x - rect.optDouble(2)));
            double dy = Math.max(0, Math.max(y - point.y, point.y - y - rect.optDouble(3)));
            if (Math.hypot(dx, dy * aspect) <= radius) return true;
        }
        return false;
    }

    private void addReaderDock() {
        LinearLayout footer = style.column();
        footer.setBackgroundColor(style.color("surface"));
        View border = new View(this);
        border.setBackgroundColor(style.color("line"));
        footer.addView(border, new LinearLayout.LayoutParams(-1, dp(1)));

        LinearLayout info = new LinearLayout(this);
        info.setGravity(Gravity.CENTER_VERTICAL);
        info.setPadding(dp(12), 0, dp(7), 0);
        deckTitle = style.text("", 13, "ink", true);
        deckTitle.setSingleLine(true);
        deckTitle.setEllipsize(TextUtils.TruncateAt.END);
        info.addView(deckTitle, new LinearLayout.LayoutParams(0, -2, 1));
        pageIndicator = chrome.action("", () -> jumpToPage(currentPage));
        info.addView(pageIndicator);
        footer.addView(info);

        LinearLayout progress = new LinearLayout(this);
        progress.setGravity(Gravity.CENTER_VERTICAL);
        progress.setPadding(dp(12), 0, dp(12), dp(2));
        readingProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        readingProgress.setMax(readingSequence.count());
        readingProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(style.color("bar")));
        readingProgress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(style.color("line")));
        readingProgress.setContentDescription("Collection reading progress");
        progress.addView(readingProgress, new LinearLayout.LayoutParams(0, dp(3), 1));
        progressText = style.text("", 11, "muted", false);
        progressText.setPadding(dp(8), 0, 0, 0);
        progress.addView(progressText);
        footer.addView(progress);

        LinearLayout actions = new LinearLayout(this);
        if (readingSequence.decks().size() > 1) addDockAction(actions, chrome.action("Decks", this::showDecks));
        if (getResources().getConfiguration().screenWidthDp >= 650) {
            nativeDrawToggle = chrome.action(drawActive ? "Close Draw" : "Draw", this::toggleDrawing);
            addDockAction(actions, nativeDrawToggle);
        }
        bookmarkAction = chrome.action("Bookmarks", () -> showAnnotations(true));
        addDockAction(actions, bookmarkAction);
        addDockAction(actions, chrome.action("Add note", () -> editNote(document, currentPage, null)));
        readerOptions = chrome.action("⋯", this::showReaderOptions);
        readerOptions.setContentDescription("Reader options");
        actions.addView(readerOptions, new LinearLayout.LayoutParams(dp(48), -2));
        footer.addView(actions);
        drawBar = column();
        drawBar.setPadding(dp(5), dp(2), dp(5), 0);
        drawBar.setVisibility(drawActive ? View.VISIBLE : View.GONE);
        if (drawActive) buildDrawBar();
        ((ZoomListView) pageList).setDrawInput(drawActive, settings.getBoolean("handsDrawing", true));
        footer.addView(drawBar);
        root.addView(footer, new LinearLayout.LayoutParams(-1, -2));
    }

    private int pagesRead(PdfDeckSequence.Deck deck) {
        JSONArray reads = deck.document.state.optJSONArray("read");
        return reads == null ? 0 : Math.min(reads.length(), deck.count());
    }

    private void updateReaderControls() {
        if (pageIndicator == null) return;
        if (undoInk != null) undoInk.setEnabled(latestDrawing() != null);
        deckTitle.setText(deckName(document.title));
        pageIndicator.setText(currentPage + " / " + pageCount);
        pageIndicator.setContentDescription("Page " + currentPage + " of " + pageCount + ". Jump to page");
        int read = 0;
        for (PdfDeckSequence.Deck deck : readingSequence.decks()) read += pagesRead(deck);
        progressText.setText(read + " / " + readingSequence.count() + " read");
        readingProgress.setProgress(read);
        boolean bookmarked = document.state.optJSONObject("bookmarks").has(String.valueOf(currentPage));
        bookmarkAction.setTextColor(style.color(bookmarked ? "aux" : "ink"));
    }

    private void refreshPageAnnotations() {
        if (pageAdapter != null) pageAdapter.notifyDataSetChanged();
        updateReaderControls();
    }

    private void addDockAction(LinearLayout row, Button button) {
        row.addView(button, new LinearLayout.LayoutParams(0, -2, 1));
    }

    private LinearLayout tourCard() {
        String[] titles = {"Move through slides", "Track reading progress", "Keep bookmarks and notes"};
        String[] steps = {
                "Scroll through pages and decks. Pinch to zoom or tap Decks to jump.",
                "Tap the ✓ below a slide to record it as read. The bar shows how much of the collection you’ve read.",
                "Tap Bookmarks to save or revisit pages. Use Add note to write a note."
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
        if (deckDrawer != null) closeDecks();
        else if (document != null) showLibrary();
        else super.onBackPressed();
    }

    private EditText field(String hint, String value, int maxLength) {
        EditText input = new EditText(this);
        input.setHint(hint);
        input.setTextColor(style.color("ink"));
        input.setHintTextColor(style.color("muted"));
        input.setBackgroundTintList(android.content.res.ColorStateList.valueOf(style.color("aux")));
        input.setText(value);
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLength)});
        return input;
    }

    private void editBookmark(StudyLibrary.Document item, int number) {
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
        JSONObject bookmarks = item.state.optJSONObject("bookmarks");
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
                    changeState(item, () -> bookmarks.put(key, new JSONArray()
                            .put(name.isEmpty() ? "Page " + number : name).put(description.getText().toString().trim())));
                    refreshPageAnnotations();
                });
        if (old != null) dialog.setNeutralButton("Remove", (ignored, which) -> {
            changeState(item, () -> bookmarks.remove(key));
            refreshPageAnnotations();
        });
        dialog.show();
    }

    private void showDiagram(StudyLibrary.Document item, int page, JSONObject note) {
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
                    .setNeutralButton("Edit note", (ignored, which) -> editNote(item, page, note)).show();
        } catch (IllegalArgumentException | IOException error) {
            showError(error);
        }
    }

    private void editNote(StudyLibrary.Document item, int number, JSONObject existing) {
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
        String id = existing == null ? UUID.randomUUID().toString() : existing.optString("id");
        String[] savedBody = {existing == null ? "" : existing.optString("body")};
        EditText note = field("Page note", savedBody[0], 24000);
        note.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        note.setGravity(Gravity.TOP | Gravity.START);
        note.setMinLines(3);
        note.setMaxLines(7);
        TextView status = style.text(existing == null ? "Changes save automatically" : "Saved", 12, "muted", false);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout content = column();
        content.setPadding(dp(20), dp(8), dp(20), dp(12));
        content.addView(note);
        addSpaced(content, status, 10);

        BooleanSupplier persistDraft = () -> {
            String body = note.getText().toString();
            if (existing == null && body.trim().isEmpty()) body = "";
            if (body.equals(savedBody[0])) {
                status.setText(existing == null && body.isEmpty() ? "Changes save automatically" : "Saved");
                return true;
            }
            try {
                JSONObject updated = null;
                if (existing != null) updated = new JSONObject(existing.toString());
                else if (!body.isEmpty()) updated = new JSONObject().put("id", id).put("page", number)
                        .put("rects", new JSONArray()).put("color", "lime");
                if (updated != null) updated.put("body", body).put("annotate", true);
                writeNote(item, id, updated);
                savedBody[0] = body;
                status.setText("Saved");
                return true;
            } catch (Exception error) {
                status.setText("Couldn’t save");
                showError(error);
                return false;
            }
        };
        Runnable saveDraft = persistDraft::getAsBoolean;
        BooleanSupplier flushDraft = () -> {
            positionHandler.removeCallbacks(saveDraft);
            return persistDraft.getAsBoolean();
        };
        note.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                status.setText("Saving…");
                positionHandler.removeCallbacks(saveDraft);
                positionHandler.postDelayed(saveDraft, 350);
            }
            @Override public void afterTextChanged(Editable editable) {}
        });

        AlertDialog.Builder builder = dialog().setTitle(existing == null ? "Add note" : "Edit note")
                .setView(content).setPositiveButton("Done", null);
        if (existing != null) builder.setNeutralButton("Remove", null);
        AlertDialog editor = builder.show();
        editor.setCanceledOnTouchOutside(false);
        saveOpenNote = flushDraft;
        editor.setOnDismissListener(ignored -> {
            if (saveOpenNote == flushDraft) {
                flushDraft.getAsBoolean();
                saveOpenNote = null;
            }
            if (!isDestroyed()) refreshPageAnnotations();
        });
        editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            if (flushDraft.getAsBoolean()) editor.dismiss();
        });
        if (existing != null) editor.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(view -> {
            Runnable remove = () -> {
                try {
                    writeNote(item, id, null);
                    positionHandler.removeCallbacks(saveDraft);
                    saveOpenNote = null;
                    editor.dismiss();
                } catch (Exception error) {
                    showError(error);
                }
            };
            JSONArray rects = existing.optJSONArray("rects");
            if (rects != null && rects.length() > 0 && !existing.has("image")
                    && (existing.optBoolean("annotate") || note.length() > 0)) {
                dialog().setTitle("Highlight with an attached note")
                        .setMessage("Delete this highlight and its attached note?")
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton("Delete", (ignored, which) -> remove.run()).show();
            } else remove.run();
        });
    }

    private void writeNote(StudyLibrary.Document item, String id, JSONObject updated) throws Exception {
        if (busy) throw new IOException("Wait for the transfer to finish before editing.");
        JSONObject notes = item.state.getJSONObject("notes");
        JSONObject previous = notes.optJSONObject(id);
        notes.put(id, updated);
        try {
            readingLibrary.save(item);
        } catch (Exception error) {
            notes.put(id, previous);
            throw error;
        }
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

    private void changeState(StudyLibrary.Document item, Operation change) {
        if (busy) {
            showError(new IOException("Wait for the transfer to finish before editing."));
            return;
        }
        try {
            change.run();
            readingLibrary.save(item);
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
