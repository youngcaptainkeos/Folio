package io.folioreader.mobile;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.util.Log;
import android.util.LruCache;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.ListView;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.Executor;

final class PdfScrollAdapter extends BaseAdapter {
    interface PageLayout {
        View create(PdfDeckSequence.Deck deck, int number, PdfPageView page, View viewport);
    }

    private final Activity activity;
    private final Executor worker;
    private final PdfDeckSequence sequence;
    private float zoom;
    private int horizontalOffset;
    private final int horizontalPadding;
    private final PageLayout layout;
    private final Set<Integer> failed = new HashSet<>();
    private final LruCache<Integer, Bitmap> cache = new LruCache<Integer, Bitmap>(24 * 1024 * 1024) {
        @Override protected int sizeOf(Integer page, Bitmap bitmap) {
            return bitmap.getAllocationByteCount();
        }
    };
    private boolean rendering;
    private boolean closed;

    PdfScrollAdapter(Activity activity, Executor worker, PdfDeckSequence sequence, float zoom,
                     int horizontalPadding, PageLayout layout) {
        this.activity = activity;
        this.worker = worker;
        this.sequence = sequence;
        this.zoom = zoom;
        this.horizontalPadding = horizontalPadding;
        this.layout = layout;
    }

    @Override public int getCount() { return sequence.count(); }
    @Override public PdfDeckSequence.Deck getItem(int position) { return sequence.at(position); }
    @Override public long getItemId(int position) { return position; }
    @Override public boolean hasStableIds() { return true; }

    private final class PageRow extends FrameLayout {
        private int index = -1;
        private final PdfPageView page = new PdfPageView(activity);
        private final FrameLayout viewport = new FrameLayout(activity);
        private Bitmap bound;
        private float boundZoom;
        private float ratio;

        PageRow() {
            super(activity);
            viewport.addView(page, new FrameLayout.LayoutParams(-2, -2));
            viewport.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                if (right > left && index >= 0) measurePage(right - left);
            });
        }

        void bind(int position, int width) {
            boolean changed = index != position || boundZoom != zoom;
            index = position;
            boundZoom = zoom;
            PdfDeckSequence.Deck deck = getItem(position);
            int number = position - deck.first + 1;
            ratio = deck.ratios[number - 1];
            if (viewport.getParent() instanceof ViewGroup)
                ((ViewGroup) viewport.getParent()).removeView(viewport);
            removeAllViews();
            attachBitmap(changed ? cache.get(position) : bound);
            if (bound == null) attachBitmap(cache.get(position));
            page.setContentDescription("PDF page " + number + " of " + deck.count());
            addView(layout.create(deck, number, page, viewport),
                    new FrameLayout.LayoutParams(-1, -2));
            int viewportWidth = viewport.getWidth() > 0 ? viewport.getWidth() : width;
            measurePage(viewportWidth);

        }

        private void measurePage(int width) {
            int desiredWidth = Math.max(1, Math.round(width * zoom));
            int desiredHeight = Math.max(1, Math.round(desiredWidth * ratio));
            FrameLayout.LayoutParams size = (FrameLayout.LayoutParams) page.getLayoutParams();
            if (size.width != desiredWidth || size.height != desiredHeight) {
                size.width = desiredWidth;
                size.height = desiredHeight;
                page.setLayoutParams(size);
            }
            page.setPageSize(desiredWidth, desiredHeight);
            applyHorizontalOffset(width);
        }

        void applyHorizontalOffset(int width) {
            int overflow = Math.max(0, Math.round(width * zoom) - width);
            viewport.scrollTo(Math.min(horizontalOffset, overflow), 0);
        }

        void attachBitmap(Bitmap bitmap) {
            bound = bitmap;
            page.setBitmap(bitmap);
            page.setUnavailable(failed.contains(index));
        }
    }

    @Override public View getView(int position, View recycled, ViewGroup parent) {
        PageRow row = recycled instanceof PageRow ? (PageRow) recycled : new PageRow();
        int width = parent.getWidth();
        if (width <= 0) width = activity.getResources().getDisplayMetrics().widthPixels;
        row.bind(position, Math.max(1, width - horizontalPadding));
        return row;
    }

    void renderNear(ListView list) {
        if (closed || rendering || list.getChildCount() == 0) return;
        int first = list.getFirstVisiblePosition();
        int last = list.getLastVisiblePosition();
        for (int i = 0; i < list.getChildCount(); i++) {
            PageRow row = (PageRow) list.getChildAt(i);
            if (row.bound != null || failed.contains(row.index)) continue;
            Bitmap bitmap = cache.get(row.index);
            if (bitmap != null) row.attachBitmap(bitmap);
            else {
                render(list, row.index);
                return;
            }
        }
        if (last + 1 < getCount() && cache.get(last + 1) == null && !failed.contains(last + 1)) {
            render(list, last + 1);
        } else if (first > 0 && cache.get(first - 1) == null && !failed.contains(first - 1)) {
            render(list, first - 1);
        }
    }

    private void render(ListView list, int position) {
        rendering = true;
        int viewportWidth = list.getWidth();
        if (viewportWidth <= 0) viewportWidth = activity.getResources().getDisplayMetrics().widthPixels;
        int width = Math.min(2000, Math.round(viewportWidth * zoom));
        float renderZoom = zoom;
        PdfDeckSequence.Deck deck = getItem(position);
        worker.execute(() -> {
            Bitmap result = null;
            try (PdfRenderer renderer = StudyLibrary.openPdf(deck.file);
                 PdfRenderer.Page page = renderer.openPage(position - deck.first)) {
                double scale = Math.min((double) width / page.getWidth(), 2100.0 / page.getHeight());
                result = Bitmap.createBitmap(Math.max(1, (int) (page.getWidth() * scale)),
                        Math.max(1, (int) (page.getHeight() * scale)), Bitmap.Config.ARGB_8888);
                result.eraseColor(Color.WHITE);
                page.render(result, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            } catch (Exception error) {
                if (result != null) result.recycle();
                result = null;
                Log.w("Folio", "Could not render PDF page " + (position + 1), error);
            }
            Bitmap bitmap = result;
            activity.runOnUiThread(() -> {
                rendering = false;
                if (closed || activity.isDestroyed() || renderZoom != zoom) {
                    if (bitmap != null) bitmap.recycle();
                    if (!closed && !activity.isDestroyed()) renderNear(list);
                    return;
                }
                if (bitmap != null) cache.put(position, bitmap);
                else failed.add(position);
                for (int i = 0; i < list.getChildCount(); i++) {
                    PageRow row = (PageRow) list.getChildAt(i);
                    if (row.index == position) row.attachBitmap(bitmap);
                }
                // Render only the current viewport and its neighbors, even during a fast fling.
                list.post(() -> renderNear(list));
            });
        });
    }

    void setZoom(float value) {
        if (zoom == value) return;
        zoom = value;
        cache.evictAll();
        notifyDataSetChanged();
    }

    int setHorizontalOffset(ListView list, int offset) {
        int width = Math.max(0, list.getWidth() - horizontalPadding);
        horizontalOffset = Math.min(Math.max(0, offset), Math.max(0, Math.round(width * zoom) - width));
        for (int index = 0; index < list.getChildCount(); index++) {
            View view = list.getChildAt(index);
            if (view instanceof PageRow) {
                PageRow row = (PageRow) view;
                row.applyHorizontalOffset(row.viewport.getWidth());
            }
        }
        return horizontalOffset;
    }

    void close() {
        closed = true;
        cache.evictAll();
    }
}
