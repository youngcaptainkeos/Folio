package io.folioreader.mobile;

import android.app.Activity;
import android.content.res.Configuration;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

final class FolioStyle {
    final Activity activity;
    final JSONObject themes;
    final JSONObject colors;
    final boolean light;

    FolioStyle(Activity activity, String family, String mode) throws Exception {
        this.activity = activity;
        boolean systemLight = (activity.getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES;
        light = "light".equals(mode) || ("system".equals(mode) && systemLight);
        try (InputStream input = activity.getAssets().open("themes.json");
             ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) bytes.write(buffer, 0, count);
            themes = new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
        }
        JSONObject palette = themes.optJSONObject(family);
        if (palette == null) palette = themes.getJSONObject("vscode-2026");
        colors = palette.getJSONObject(light ? "light" : "dark");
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
