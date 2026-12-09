package io.folioreader.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PointF;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.BiFunction;
import java.util.function.IntSupplier;

final class PdfPageView extends View {
    private Bitmap bitmap;
    private int pageWidth = 1;
    private int pageHeight = 1;
    private boolean unavailable;
    private List<JSONObject> notes = java.util.Collections.emptyList();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint inkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private BiConsumer<List<PointF>, Integer> draw;
    private BiFunction<List<PointF>, Integer, List<JSONObject>> erasePreview;
    private List<JSONObject> previewNotes;
    private IntSupplier size;
    private int draftSize;
    private boolean hands, light;
    private String tool, ink;
    private List<PointF> draft;

    void inkTheme(boolean light) {
        this.light = light;
    }

    void drawing(boolean hands, String tool, String ink, IntSupplier size,
                 BiConsumer<List<PointF>, Integer> finish,
                 BiFunction<List<PointF>, Integer, List<JSONObject>> erasePreview) {
        this.hands = hands;
        this.tool = tool;
        this.ink = ink;
        this.size = size;
        this.erasePreview = erasePreview;
        draw = finish;
    }

    private void point(float px, float py) {
        if (draft.size() >= SlideInk.MAX_POINTS) return;
        PointF point = new PointF(Math.max(0, Math.min(1, px / getWidth())),
                Math.max(0, Math.min(1, py / getHeight())));
        if (!draft.isEmpty()) {
            PointF last = draft.get(draft.size() - 1);
            if (Math.hypot((last.x - point.x) * getWidth(), (last.y - point.y) * getHeight()) < .25) return;
        }
        draft.add(point);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN && draw != null && (hands || SlideInk.stylus(event))) {
            if (bitmap == null) return super.onTouchEvent(event);
            draft = new ArrayList<>();
            draftSize = size.getAsInt();
            point(event.getX(), event.getY());
            if (erasePreview != null) previewNotes = erasePreview.apply(draft, draftSize);
            getParent().requestDisallowInterceptTouchEvent(true);
            invalidate();
            return true;
        }
        if (draft == null) return super.onTouchEvent(event);
        if (action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_UP ||
                action == MotionEvent.ACTION_POINTER_UP && event.getActionIndex() == 0) {
            for (int i = 0; i < event.getHistorySize(); i++) {
                point(event.getHistoricalX(i), event.getHistoricalY(i));
            }
            point(event.getX(), event.getY());
            if (action != MotionEvent.ACTION_MOVE) {
                List<PointF> completed = draft;
                draft = null;
                previewNotes = null;
                if (draw != null) draw.accept(completed, draftSize);
            } else if (erasePreview != null) previewNotes = erasePreview.apply(draft, draftSize);
        } else if (action == MotionEvent.ACTION_CANCEL) {
            draft = null;
            previewNotes = null;
        }
        invalidate();
        return true;
    }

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
        for (JSONObject note : previewNotes == null ? notes : previewNotes) {
            JSONObject stroke = note.optJSONObject("stroke");
            if (stroke != null) {
                drawStroke(canvas, SlideInk.decode(stroke.optJSONArray("points")),
                        stroke.optString("tool"), stroke.optString("ink"),
                        stroke.optInt("size", SlideInk.defaultSize(stroke.optString("tool"))));
                continue;
            }
            JSONArray marks = note.optJSONArray("rects");
            if (marks == null) continue;
            paint.setColor(note.has("ink") ? SlideInk.tint(note.optString("ink"), 92, light)
                    : highlightColor(note.optString("color")));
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
        if (draft != null && !"text".equals(tool) && !"eraser".equals(tool)) {
            drawStroke(canvas, draft, tool, ink, draftSize);
        }
        paint.setStyle(Paint.Style.FILL);
    }

    private void drawStroke(Canvas canvas, List<PointF> points, String type, String color, int width) {
        if (points.isEmpty()) return;
        Path path = new Path();
        PointF start = points.get(0);
        path.moveTo(start.x * getWidth(), start.y * getHeight());
        SlideInk.segments(points, (from, control, end) -> {
            if (control == null) path.lineTo(end.x * getWidth(), end.y * getHeight());
            else path.quadTo(control.x * getWidth(), control.y * getHeight(),
                    end.x * getWidth(), end.y * getHeight());
        });
        inkPaint.setStrokeCap(Paint.Cap.ROUND);
        inkPaint.setStrokeJoin(Paint.Join.ROUND);
        if ("pen".equals(type)) {
            strokePart(canvas, path, points, width, SlideInk.color(color, light));
        } else {
            strokePart(canvas, path, points, width + 1.5f, 0x29ffffff);
            strokePart(canvas, path, points, width, SlideInk.tint(color, 97, light));
        }
    }

    private void strokePart(Canvas canvas, Path path, List<PointF> points, float width, int color) {
        float size = width * getWidth() / 1000;
        inkPaint.setColor(color);
        if (points.size() == 1) {
            inkPaint.setStyle(Paint.Style.FILL);
            canvas.drawCircle(points.get(0).x * getWidth(), points.get(0).y * getHeight(), size / 2, inkPaint);
        } else {
            inkPaint.setStyle(Paint.Style.STROKE);
            inkPaint.setStrokeWidth(size);
            canvas.drawPath(path, inkPaint);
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
