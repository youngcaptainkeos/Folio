package io.folioreader.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.Configuration;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;
import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

final class FolioStyle {
    final Activity activity;
    final JSONObject themes;
    final JSONObject colors;
    final boolean light;

    FolioStyle(Activity activity, String family, String mode) {
        this.activity = activity;
        boolean systemLight = (activity.getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES;
        light = "light".equals(mode) || ("system".equals(mode) && systemLight);
        themes = loadThemes();
        JSONObject palette = themes.optJSONObject(family);
        if (palette == null) palette = themes.optJSONObject("vscode-2026");
        JSONObject selected = palette == null ? null : palette.optJSONObject(light ? "light" : "dark");
        colors = selected == null ? fallbackColors() : selected;
    }

    private JSONObject loadThemes() {
        try (InputStream input = activity.getAssets().open("themes.json");
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) bytes.write(buffer, 0, count);
            return new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
        } catch (IOException | JSONException error) {
            Log.w("Folio", "Could not read bundled themes", error);
            return new JSONObject();
        }
    }

    private JSONObject fallbackColors() {
        java.util.Map<String, String> entries = new java.util.HashMap<>();
        entries.put("bg", "#121314");
        entries.put("surface", "#191a1b");
        entries.put("raised", "#191a1b");
        entries.put("line", "#2a2b2c");
        entries.put("ink", "#bbbebf");
        entries.put("muted", "#8c8c8c");
        entries.put("accent", "#297aa0");
        entries.put("bar", "#297aa0");
        entries.put("aux", "#498eae");
        entries.put("accent-ink", "#f8f9f9");
        return new JSONObject(entries);
    }

    int dp(int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }

    int color(String token) {
        return Color.parseColor(colors.optString(token, colors.optString("accent")));
    }

    GradientDrawable surface(String fill, String border, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color(fill));
        shape.setCornerRadius(dp(radius));
        if (border != null) shape.setStroke(dp(1), color(border));
        return shape;
    }

    void systemBars() {
        activity.getWindow().setStatusBarColor(color("surface"));
        activity.getWindow().setNavigationBarColor(color("bg"));
        int appearance = light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0;
        activity.getWindow().getDecorView().setSystemUiVisibility(appearance);
    }

    LinearLayout column() {
        LinearLayout view = new LinearLayout(activity);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }

    TextView text(String content, int size, String token, boolean bold) {
        TextView label = new TextView(activity);
        label.setText(content);
        label.setTextSize(size);
        label.setTextColor(color(token));
        label.setIncludeFontPadding(false);
        if (bold) label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return label;
    }

    AlertDialog.Builder dialog() {
        return new AlertDialog.Builder(activity, light
                ? android.R.style.Theme_Material_Light_Dialog_Alert
                : android.R.style.Theme_Material_Dialog_Alert) {
            @Override public AlertDialog show() {
                AlertDialog dialog = super.show();
                if (dialog.getWindow() != null) {
                    dialog.getWindow().setBackgroundDrawable(surface("surface", "line", 14));
                    tintDialogText(dialog.getWindow().getDecorView());
                }
                return dialog;
            }
        };
    }

    private void tintDialogText(View view) {
        if (view instanceof Button) {
            Button control = (Button) view;
            control.setAllCaps(false);
            control.setTextColor(color("aux"));
        } else if (view instanceof TextView && !(view instanceof EditText)) {
            ((TextView) view).setTextColor(color("ink"));
        } else if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) tintDialogText(group.getChildAt(i));
        }
    }

    Button button(String label, boolean primary, Runnable action) {
        Button button = new Button(activity);
        button.setText(label);
        button.setTextColor(color(primary ? "accent-ink" : "ink"));
        button.setTextSize(14);
        button.setAllCaps(false);
        button.setLetterSpacing(0);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setMinHeight(dp(48));
        button.setMinimumHeight(dp(48));
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setPadding(dp(8), dp(6), dp(8), dp(6));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33999999),
                surface(primary ? "accent" : "raised", primary ? null : "line", 10), null));
        button.setOnClickListener(view -> action.run());
        return button;
    }
}
