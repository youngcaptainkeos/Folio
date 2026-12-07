package io.folioreader.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

final class PdfPageView extends View {
    private Bitmap bitmap;
    private int pageWidth = 1;
    private int pageHeight = 1;
    private boolean unavailable;
    private List<JSONObject> notes = java.util.Collections.emptyList();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final RectF bounds = new RectF();

    PdfPageView(Context context) {
        super(context);
        setBackgroundColor(android.graphics.Color.WHITE);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
    }

    void setPageSize(int width, int height) {
        if (pageWidth == width && pageHeight == height) return;
        pageWidth = width;
        pageHeight = height;
        requestLayout();
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        // HorizontalScrollView measures its child with an unspecified width.
        setMeasuredDimension(resolveSize(pageWidth, widthSpec), resolveSize(pageHeight, heightSpec));
    }

    void setBitmap(Bitmap bitmap) {
        this.bitmap = bitmap;
        invalidate();
    }

    void setNotes(List<JSONObject> notes) {
        this.notes = notes;
        invalidate();
    }

    void setUnavailable(boolean unavailable) {
        this.unavailable = unavailable;
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        if (bitmap == null) {
            paint.setColor(android.graphics.Color.DKGRAY);
            paint.setTextSize(14 * getResources().getDisplayMetrics().scaledDensity);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(unavailable ? "Page unavailable" : "Loading page…",
                    getWidth() / 2f, getHeight() / 2f, paint);
            return;
        }
        bounds.set(0, 0, getWidth(), getHeight());
        paint.setAlpha(255);
        canvas.drawBitmap(bitmap, null, bounds, paint);
        for (JSONObject note : notes) {
            JSONArray marks = note.optJSONArray("rects");
            if (marks == null) continue;
            paint.setColor(highlightColor(note.optString("color")));
            boolean diagram = note.has("image");
            paint.setStyle(diagram ? Paint.Style.STROKE : Paint.Style.FILL);
            if (diagram) paint.setStrokeWidth(2 * getResources().getDisplayMetrics().density);
            for (int i = 0; i < marks.length(); i++) {
                JSONArray rect = marks.optJSONArray(i);
                if (rect == null || rect.length() != 4) continue;
                // Desktop Folio stores highlight bounds in fractions of the page.
                float x = (float) rect.optDouble(0) * getWidth();
                float y = (float) rect.optDouble(1) * getHeight();
                float w = (float) rect.optDouble(2) * getWidth();
                float h = (float) rect.optDouble(3) * getHeight();
                canvas.drawRect(x, y, x + w, y + h, paint);
            }
        }
        paint.setStyle(Paint.Style.FILL);
    }

    private static int highlightColor(String color) {
        switch (color) {
            case "violet": return 0x66bc95f1;
            case "aqua": return 0x6663d2c9;
            case "amber": return 0x66ffc46c;
            default: return 0x66b7d553;
        }
    }
}
