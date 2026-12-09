package io.folioreader.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.IntConsumer;

final class ReaderSettings {
    static final String[] ZOOM_LABELS = {"Fit to width", "125%", "150%", "200%"};
    static final float[] ZOOM_VALUES = {1, 1.25f, 1.5f, 2};
    private static final String[] MODE_IDS = {"dark", "light", "system"};
    private static final String[] MODE_LABELS = {"Dark", "Light", "Follow system"};
    private static final String[] SWATCH_TOKENS = {"bg", "raised", "accent", "ink"};

    private final Activity activity;
    private final FolioStyle style;
    private final SharedPreferences settings;
    private final List<String> themeIds = new ArrayList<>();
    private final List<String> themeNames = new ArrayList<>();
    private final Runnable onChanged;
    private final Dialog dialog;
    private final String initialTheme;
    private final String initialMode;
    private final int initialZoom;
    private final boolean initialHighlights;
    private final boolean initialHands;
    private final boolean initialEraseHighlights;
    private final boolean initialObjectEraser;
    private boolean highlights;
    private boolean hands;
    private boolean eraseHighlights;
    private boolean objectEraser;
    private int theme;
    private int mode;
    private int zoom;

    ReaderSettings(Activity activity, FolioStyle style, SharedPreferences settings, Runnable onChanged) {
        this.activity = activity;
        this.style = style;
        this.settings = settings;
        this.onChanged = onChanged;
        style.themes.keys().forEachRemaining(id -> {
            themeIds.add(id);
            themeNames.add(style.themes.optJSONObject(id).optString("label", id));
        });
        initialTheme = settings.getString("palette", "vscode-2026");
        initialMode = settings.getString("mode", "dark");
        initialZoom = defaultZoomIndex(settings);
        initialHighlights = highlights = settings.getBoolean("highlightsInNotes", false);
        initialHands = hands = settings.getBoolean("handsDrawing", true);
        initialEraseHighlights = eraseHighlights = settings.getBoolean("eraseTextHighlights", true);
        initialObjectEraser = objectEraser = settings.getBoolean("objectEraser", false);
        theme = Math.max(0, themeIds.indexOf(initialTheme));
        mode = Math.max(0, Arrays.asList(MODE_IDS).indexOf(initialMode));
        zoom = initialZoom;
        dialog = new Dialog(activity);
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
    }

    static int defaultZoomIndex(SharedPreferences settings) {
        int value = settings.getInt("defaultZoom", 0);
        return Math.max(0, Math.min(ZOOM_VALUES.length - 1, value));
    }

    void show() {
        draw();
        dialog.setOnDismissListener(ignored -> {
            String selectedTheme = themeIds.isEmpty() ? initialTheme : themeIds.get(theme);
            if (initialTheme.equals(selectedTheme) && initialMode.equals(MODE_IDS[mode]) && initialZoom == zoom
                    && initialHighlights == highlights && initialHands == hands
                    && initialEraseHighlights == eraseHighlights && initialObjectEraser == objectEraser) return;
            settings.edit().putString("palette", selectedTheme).putString("mode", MODE_IDS[mode])
                    .putInt("defaultZoom", zoom).putBoolean("highlightsInNotes", highlights)
                    .putBoolean("handsDrawing", hands).putBoolean("eraseTextHighlights", eraseHighlights)
                    .putBoolean("objectEraser", objectEraser).apply();
            onChanged.run();
        });
        dialog.show();
        dialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        dialog.getWindow().setLayout(Math.min(style.dp(480),
                activity.getResources().getDisplayMetrics().widthPixels - style.dp(32)), -2);
    }

    private void draw() {
        ScrollView scroll = new ScrollView(activity);
        LinearLayout content = style.column();
        content.setPadding(style.dp(16), style.dp(16), style.dp(16), style.dp(12));
        content.setBackground(style.surface("surface", "line", 18));
        scroll.addView(content);
        dialog.setContentView(scroll);

        content.addView(style.text("Settings", 22, "ink", true));
        LinearLayout appearance = card(content, "Appearance");
        if (!themeIds.isEmpty()) {
            addRow(appearance, "Theme", themeNames.get(theme), themeSwatches(),
                    () -> choose("Theme", themeNames.toArray(new String[0]), theme, index -> theme = index));
        }
        addRow(appearance, "Mode", MODE_LABELS[mode], null,
                () -> choose("Mode", MODE_LABELS, mode, index -> mode = index));
        LinearLayout reading = card(content, "Reading");
        addRow(reading, "Default zoom", ZOOM_LABELS[zoom], null,
                () -> choose("Default zoom", ZOOM_LABELS, zoom, index -> zoom = index));

        LinearLayout drawing = card(content, "Drawing");
        String[] eraserLabels = {"Pixel eraser", "Object eraser"};
        addRow(drawing, "Eraser type", eraserLabels[objectEraser ? 1 : 0], null,
                () -> choose("Eraser type", eraserLabels, objectEraser ? 1 : 0, index -> objectEraser = index == 1));
        addSwitch(drawing, "Hands drawing", hands, checked -> hands = checked);
        addSwitch(drawing, "Erase text highlights", eraseHighlights, checked -> eraseHighlights = checked);
        addSwitch(drawing, "Save new text highlights in Notes", highlights, checked -> highlights = checked);

        View done = style.button("Done", true, dialog::dismiss);
        LinearLayout.LayoutParams doneParams = new LinearLayout.LayoutParams(-1, -2);
        doneParams.topMargin = style.dp(12);
        content.addView(done, doneParams);
    }

    private void addSwitch(LinearLayout parent, String label, boolean checked, java.util.function.Consumer<Boolean> onToggle) {
        android.widget.Switch toggle = new android.widget.Switch(activity);
        toggle.setText(label);
        toggle.setTextColor(style.color("ink"));
        toggle.setMinHeight(style.dp(48));
        toggle.setChecked(checked);
        toggle.setOnCheckedChangeListener((view, value) -> onToggle.accept(value));
        parent.addView(toggle);
    }

    private LinearLayout card(LinearLayout parent, String title) {
        LinearLayout card = style.column();
        card.setPadding(style.dp(10), style.dp(10), style.dp(10), style.dp(4));
        card.setBackground(style.surface("raised", "line", 12));
        card.addView(style.text(title, 14, "ink", true));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = style.dp(12);
        parent.addView(card, params);
        return card;
    }

    private void addRow(LinearLayout card, String label, String value, View swatches, Runnable action) {
        LinearLayout row = new LinearLayout(activity);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(style.dp(48));
        row.setFocusable(true);
        row.setContentDescription(label + ", " + value);
        row.setOnClickListener(ignored -> action.run());
        row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33999999), null,
                style.surface("raised", null, 6)));

        TextView title = style.text(label, 14, "ink", false);
        title.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        if (swatches != null) row.addView(swatches);
        TextView current = style.text(value, 13, "muted", false);
        current.setMaxWidth(style.dp(130));
        current.setSingleLine(true);
        current.setEllipsize(TextUtils.TruncateAt.END);
        current.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(current);
        TextView arrow = style.text("›", 20, "muted", false);
        arrow.setPadding(style.dp(7), 0, 0, 0);
        arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(arrow);
        card.addView(row, new LinearLayout.LayoutParams(-1, -2));
    }

    private View themeSwatches() {
        LinearLayout swatches = new LinearLayout(activity);
        swatches.setPadding(0, 0, style.dp(8), 0);
        int night = activity.getResources().getConfiguration().uiMode
                & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        boolean light = mode == 1 || (mode == 2 && night != android.content.res.Configuration.UI_MODE_NIGHT_YES);
        JSONObject palette = style.themes.optJSONObject(themeIds.get(theme)).optJSONObject(light ? "light" : "dark");
        if (palette == null) return swatches;
        for (String token : SWATCH_TOKENS) {
            View chip = new View(activity);
            GradientDrawable background = new GradientDrawable();
            String color = palette.optString(token);
            background.setColor(color.matches("#[0-9a-fA-F]{6}") ? Color.parseColor(color) : style.color(token));
            background.setCornerRadius(style.dp(4));
            chip.setBackground(background);
            LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(style.dp(9), style.dp(9));
            size.setMarginEnd(style.dp(2));
            swatches.addView(chip, size);
        }
        return swatches;
    }

    private void choose(String title, String[] labels, int selected, IntConsumer select) {
        new AlertDialog.Builder(activity, style.light
                ? android.R.style.Theme_Material_Light_Dialog_Alert
                : android.R.style.Theme_Material_Dialog_Alert)
                .setTitle(title).setSingleChoiceItems(labels, selected, (chooser, position) -> {
                    select.accept(position);
                    chooser.dismiss();
                    draw();
                }).setNegativeButton("Cancel", null).show();
    }
}
