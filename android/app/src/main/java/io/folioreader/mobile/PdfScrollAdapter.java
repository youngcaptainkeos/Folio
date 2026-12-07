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
import android.widget.HorizontalScrollView;
import android.widget.ListView;

import java.io.File;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.Executor;

final class PdfScrollAdapter extends BaseAdapter {
    interface PageLayout {
        View create(int number, PdfPageView page, View viewport);
    }

    private final Activity activity;
    private final Executor worker;
    private final File file;
    private final float[] ratios;
    private final float zoom;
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

    PdfScrollAdapter(Activity activity, Executor worker, File file, float[] ratios, float zoom,
                     int horizontalPadding, PageLayout layout) {
        this.activity = activity;
        this.worker = worker;
        this.file = file;
        this.ratios = ratios;
        this.zoom = zoom;
        this.horizontalPadding = horizontalPadding;
        this.layout = layout;
    }

    @Override public int getCount() { return ratios.length; }
    @Override public Integer getItem(int position) { return position + 1; }
    @Override public long getItemId(int position) { return position; }
    @Override public boolean hasStableIds() { return true; }

    private final class PageRow extends FrameLayout {
        private int index = -1;
        private final PdfPageView page = new PdfPageView(activity);
        private final HorizontalScrollView viewport = new HorizontalScrollView(activity);
        private Bitmap bound;

        PageRow() {
            super(activity);
            viewport.setHorizontalScrollBarEnabled(zoom > 1);
            viewport.addView(page, new FrameLayout.LayoutParams(1, 1));
            viewport.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                if (right > left && index >= 0) measurePage(right - left);
            });
        }

        void bind(int position, int width) {
            boolean changed = index != position;
            index = position;
            if (viewport.getParent() instanceof ViewGroup)
                ((ViewGroup) viewport.getParent()).removeView(viewport);
            removeAllViews();
            attachBitmap(changed ? cache.get(position) : bound);
            if (bound == null) attachBitmap(cache.get(position));
            page.setContentDescription("PDF page " + getItem(position));
            addView(layout.create(getItem(position), page, viewport),
                    new FrameLayout.LayoutParams(-1, -2));
            int viewportWidth = viewport.getWidth() > 0 ? viewport.getWidth() : width;
            measurePage(viewportWidth);
            if (changed) viewport.scrollTo(0, 0);
        }

        private void measurePage(int width) {
            int desiredWidth = Math.max(1, Math.round(width * zoom));
            int desiredHeight = Math.max(1, Math.round(desiredWidth * ratios[index]));
            ViewGroup.LayoutParams params = page.getLayoutParams();
            if (params.width == desiredWidth && params.height == desiredHeight) return;
            params.width = desiredWidth;
            params.height = desiredHeight;
            page.setLayoutParams(params);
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
        int width = Math.min(1800, Math.round(Math.max(1, list.getWidth()) * zoom));
        worker.execute(() -> {
            Bitmap result = null;
            try (PdfRenderer renderer = StudyLibrary.openPdf(file);
                 PdfRenderer.Page page = renderer.openPage(position)) {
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
                if (closed || activity.isDestroyed()) {
                    if (bitmap != null) bitmap.recycle();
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

    void close() {
        closed = true;
        cache.evictAll();
    }
}
