package io.folioreader.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PointF;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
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
    // Match the sRGB slide filter in web/controls.html. Android matrix offsets use 0–255.
    private static final ColorMatrixColorFilter DARK_PAPER = new ColorMatrixColorFilter(new float[] {
            .186667f, -.513333f, -.513333f, 0, 234.6f,
            -.513333f, .186667f, -.513333f, 0, 234.6f,
            -.513333f, -.513333f, .186667f, 0, 234.6f,
            0, 0, 0, 1, 0
    });
    private Bitmap bitmap;
    private int pageWidth = 1;
    private int pageHeight = 1;
    private boolean unavailable;
    private List<JSONObject> notes = java.util.Collections.emptyList();
    private final Paint bitmapPaint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint inkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint eraserPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private BiConsumer<List<PointF>, Integer> draw;
    private BiFunction<List<PointF>, Integer, List<JSONObject>> erasePreview;
    private List<JSONObject> previewNotes;
    private IntSupplier size;
    private int draftSize;
    private boolean hands, light, objectEraser, eraseHighlights, draftStylus;
    private String tool, ink;
    private List<PointF> draft;

    void setLightMode(boolean light) {
        this.light = light;
        bitmapPaint.setColorFilter(light ? null : DARK_PAPER);
        invalidate();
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

    void eraserOptions(boolean objectEraser, boolean eraseHighlights) {
        this.objectEraser = objectEraser;
        this.eraseHighlights = eraseHighlights;
    }

    private void point(float px, float py, boolean isFinal) {
        if (draft.size() >= SlideInk.MAX_POINTS) return;
        PointF point = new PointF(Math.max(0, Math.min(1, px / getWidth())),
                Math.max(0, Math.min(1, py / getHeight())));
        if (!draft.isEmpty()) {
            PointF last = draft.get(draft.size() - 1);
            float threshold = isFinal ? .5f : (draftStylus ? .25f : 2.5f);
            if (Math.hypot((last.x - point.x) * getWidth(), (last.y - point.y) * getHeight()) < threshold) return;
        }
        draft.add(point);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN && draw != null && (hands || SlideInk.stylus(event))) {
            if (bitmap == null) return super.onTouchEvent(event);
            draft = new ArrayList<>();
            draftStylus = SlideInk.stylus(event);
            draftSize = size.getAsInt();
            point(event.getX(), event.getY(), false);
            if (erasePreview != null) previewNotes = erasePreview.apply(draft, draftSize);
            getParent().requestDisallowInterceptTouchEvent(true);
            invalidate();
            return true;
        }
        if (draft == null) return super.onTouchEvent(event);
        if (action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_UP ||
                action == MotionEvent.ACTION_POINTER_UP && event.getActionIndex() == 0) {
            for (int i = 0; i < event.getHistorySize(); i++) {
                point(event.getHistoricalX(i), event.getHistoricalY(i), false);
            }
            boolean isFinal = action != MotionEvent.ACTION_MOVE;
            point(event.getX(), event.getY(), isFinal);
            if (isFinal) {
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
        eraserPaint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_OUT));
        eraserPaint.setColor(0xff000000);
        eraserPaint.setStrokeCap(Paint.Cap.ROUND);
        eraserPaint.setStrokeJoin(Paint.Join.ROUND);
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
        canvas.drawBitmap(bitmap, null, bounds, bitmapPaint);
        List<JSONObject> activeNotes = previewNotes == null ? notes : previewNotes;
        boolean livePixelErase = draft != null && "eraser".equals(tool) && !objectEraser;
        for (JSONObject note : activeNotes) {
            if (!note.has("stroke") && (note.has("image") || (livePixelErase && !eraseHighlights))) {
                drawAnnotationMark(canvas, note);
            }
        }
        int eraseLayer = livePixelErase ? canvas.saveLayer(0, 0, getWidth(), getHeight(), null) : -1;
        for (JSONObject note : activeNotes) {
            JSONObject stroke = note.optJSONObject("stroke");
            if (stroke != null) {
                List<SlideInk.Cut> cuts = SlideInk.decodeCuts(stroke.optJSONArray("cuts"));
                int itemLayer = cuts.isEmpty() ? -1 : canvas.saveLayer(0, 0, getWidth(), getHeight(), null);
                drawStroke(canvas, SlideInk.decode(stroke.optJSONArray("points")),
                        stroke.optBoolean("linear", false),
                        stroke.optString("tool"), stroke.optString("ink"),
                        stroke.optInt("size", SlideInk.defaultSize(stroke.optString("tool"))));
                if (itemLayer >= 0) {
                    drawCuts(canvas, cuts);
                    canvas.restoreToCount(itemLayer);
                }
                continue;
            }
            if (!note.has("image") && (!livePixelErase || eraseHighlights)) {
                drawAnnotationMark(canvas, note);
            }
        }
        if (livePixelErase) {
            drawCut(canvas, draft, draftSize, false);
            canvas.restoreToCount(eraseLayer);
        }
        if (draft != null && !"text".equals(tool) && !"eraser".equals(tool)) {
            drawStroke(canvas, draft, false, tool, ink, draftSize);
        }
        paint.setStyle(Paint.Style.FILL);
    }

    private void drawAnnotationMark(Canvas canvas, JSONObject note) {
        JSONArray marks = note.optJSONArray("rects");
        if (marks == null) return;
        List<SlideInk.Cut> cuts = note.has("image")
                ? java.util.Collections.emptyList()
                : SlideInk.decodeCuts(note.optJSONArray("highlightCuts"));
        int itemLayer = cuts.isEmpty() ? -1 : canvas.saveLayer(0, 0, getWidth(), getHeight(), null);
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
        if (itemLayer >= 0) {
            drawCuts(canvas, cuts);
            canvas.restoreToCount(itemLayer);
        }
    }

    private void drawCuts(Canvas canvas, List<SlideInk.Cut> cuts) {
        for (SlideInk.Cut cut : cuts) {
            drawCut(canvas, cut.points, cut.size, cut.linear);
        }
    }

    private void drawCut(Canvas canvas, List<PointF> points, int width, boolean linear) {
        if (points.isEmpty()) return;
        float size = width * getWidth() / 1000f;
        if (points.size() == 1) {
            eraserPaint.setStyle(Paint.Style.FILL);
            canvas.drawCircle(points.get(0).x * getWidth(), points.get(0).y * getHeight(), size / 2f, eraserPaint);
        } else {
            eraserPaint.setStyle(Paint.Style.STROKE);
            eraserPaint.setStrokeWidth(size);
            canvas.drawPath(SlideInk.buildPath(points, linear, getWidth(), getHeight()), eraserPaint);
        }
    }

    private void drawStroke(Canvas canvas, List<PointF> points, boolean linear, String type, String color, int width) {
        if (points.isEmpty()) return;
        Path path = SlideInk.buildPath(points, linear, getWidth(), getHeight());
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
        float size = width * getWidth() / 1000f;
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
