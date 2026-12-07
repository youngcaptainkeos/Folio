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
    private final Bitmap bitmap;
    private final List<JSONObject> notes;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final RectF bounds = new RectF();

    PdfPageView(Context context, Bitmap bitmap, List<JSONObject> notes) {
        super(context);
        this.bitmap = bitmap;
        this.notes = notes;
    }

    @Override protected void onDraw(Canvas canvas) {
        bounds.set(0, 0, getWidth(), getHeight());
        paint.setAlpha(255);
        canvas.drawBitmap(bitmap, null, bounds, paint);
        for (JSONObject note : notes) {
            JSONArray marks = note.optJSONArray("rects");
            if (marks == null) continue;
            paint.setColor(highlightColor(note.optString("color")));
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
