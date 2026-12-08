package io.folioreader.mobile;

import android.content.res.ColorStateList;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupWindow;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

final class ReaderChrome {
    static final class Entry {
        final String title;
        final String detail;
        final boolean selected;
        final Runnable action;

        Entry(String title, String detail, boolean selected, Runnable action) {
            this.title = title;
            this.detail = detail;
            this.selected = selected;
            this.action = action;
        }
    }

    private final FolioStyle style;

    ReaderChrome(FolioStyle style) {
        this.style = style;
    }

    private int dp(int value) {
        return style.dp(value);
    }

    Button action(String label, Runnable callback) {
        Button button = style.button(label, false, callback);
        button.setTextSize(12);
        button.setPadding(dp(3), 0, dp(3), 0);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33999999), null,
                style.surface("surface", null, 6)));
        return button;
    }

    FrameLayout drawer(FrameLayout host, List<Entry> entries, Runnable close) {
        FrameLayout overlay = new FrameLayout(style.activity);
        View shade = new View(style.activity);
        shade.setBackgroundColor(0x66000000);
        shade.setContentDescription("Close decks");
        shade.setOnClickListener(view -> close.run());
        overlay.addView(shade, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout panel = style.column();
        panel.setClickable(true);
        panel.setBackground(style.surface("surface", null, 0));
        panel.setElevation(dp(12));
        LinearLayout header = new LinearLayout(style.activity);
        header.setPadding(dp(14), 0, dp(8), 0);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = style.text("Decks", 18, "ink", true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            title.setAccessibilityHeading(true);
        }
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        header.addView(action("Close", close));
        panel.addView(header);
        ScrollView list = makeList(entries, close);
        panel.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        int width = Math.min(dp(320), Math.max(dp(200), host.getWidth() - dp(40)));
        overlay.addView(panel, new FrameLayout.LayoutParams(width, -1, Gravity.START));
        host.addView(overlay, new FrameLayout.LayoutParams(-1, -1));
        return overlay;
    }

    PopupWindow popup(View anchor, String title, List<Entry> entries) {
        LinearLayout panel = style.column();
        panel.setPadding(dp(8), dp(10), dp(8), dp(8));
        panel.setBackground(style.surface("surface", "line", 12));
        TextView heading = style.text(title, 16, "ink", true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            heading.setAccessibilityHeading(true);
        }
        heading.setPadding(dp(8), dp(5), dp(8), dp(7));
        panel.addView(heading);

        PopupWindow popup = new PopupWindow(panel, -2, -2, true);
        popup.setBackgroundDrawable(new ColorDrawable(android.graphics.Color.TRANSPARENT));
        popup.setOutsideTouchable(true);
        popup.setElevation(dp(16));

        Rect available = new Rect();
        anchor.getWindowVisibleDisplayFrame(available);
        int[] at = new int[2];
        anchor.getLocationOnScreen(at);
        int width = Math.max(dp(180), Math.min(dp(360), available.width() - dp(24)));
        int listHeight = Math.max(dp(100), Math.min(dp(350), at[1] - available.top - dp(64)));
        ScrollView list = makeList(entries, popup::dismiss);
        panel.addView(list, new LinearLayout.LayoutParams(-1, -2));
        panel.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(listHeight + dp(42), View.MeasureSpec.AT_MOST));
        popup.setWidth(width);
        popup.setHeight(panel.getMeasuredHeight());
        popup.showAtLocation(anchor, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL, 0,
                Math.max(dp(8), available.bottom - at[1] + dp(4)));
        return popup;
    }

    private ScrollView makeList(List<Entry> entries, Runnable dismiss) {
        ScrollView scroll = new ScrollView(style.activity);
        scroll.setClipToPadding(false);
        scroll.setPadding(dp(6), dp(2), dp(6), dp(6));
        LinearLayout list = style.column();
        for (Entry entry : entries) {
            LinearLayout row = style.column();
            row.setPadding(dp(10), dp(8), dp(10), dp(8));
            row.setMinimumHeight(dp(48));
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33999999),
                    style.surface(entry.selected ? "raised" : "surface", entry.selected ? "line" : null, 8), null));
            TextView title = style.text(entry.title, 14, entry.selected ? "aux" : "ink", true);
            title.setEllipsize(TextUtils.TruncateAt.END);
            title.setMaxLines(2);
            row.addView(title);
            if (!entry.detail.isEmpty()) {
                TextView detail = style.text(entry.detail, 12, "muted", false);
                detail.setPadding(0, dp(5), 0, 0);
                detail.setMaxLines(2);
                detail.setEllipsize(TextUtils.TruncateAt.END);
                row.addView(detail);
            }
            if (entry.action != null) {
                row.setFocusable(true);
                row.setOnClickListener(view -> {
                    dismiss.run();
                    entry.action.run();
                });
            }
            list.addView(row, new LinearLayout.LayoutParams(-1, -2));
        }
        scroll.addView(list);
        return scroll;
    }
}
