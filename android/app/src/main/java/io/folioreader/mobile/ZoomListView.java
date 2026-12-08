package io.folioreader.mobile;

import android.content.Context;
import android.graphics.Canvas;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.widget.ListView;

final class ZoomListView extends ListView {
    interface ZoomListener {
        void zoomTo(float scale, float focusX, float focusY);
    }

    private final ScaleGestureDetector detector;
    private boolean multiTouch;
    private float zoom;
    private float pendingZoom;
    private float focusX;
    private float focusY;

    ZoomListView(Context context, float zoom, ZoomListener listener) {
        super(context);
        this.zoom = zoom;
        pendingZoom = zoom;
        detector = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override public boolean onScaleBegin(ScaleGestureDetector gesture) {
                pendingZoom = ZoomListView.this.zoom;
                focusX = gesture.getFocusX();
                focusY = gesture.getFocusY();
                return true;
            }

            @Override public boolean onScale(ScaleGestureDetector gesture) {
                pendingZoom = Math.max(1, Math.min(3, pendingZoom * gesture.getScaleFactor()));
                invalidate();
                return true;
            }

            @Override public void onScaleEnd(ScaleGestureDetector gesture) {
                if (Math.abs(pendingZoom - ZoomListView.this.zoom) >= .02f) {
                    ZoomListView.this.zoom = pendingZoom;
                    listener.zoomTo(pendingZoom, focusX, focusY);
                }
                pendingZoom = ZoomListView.this.zoom;
                invalidate();
            }
        });
        detector.setQuickScaleEnabled(false);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) multiTouch = false;
        if (action == MotionEvent.ACTION_POINTER_DOWN && !multiTouch) {
            multiTouch = true;
            MotionEvent cancel = MotionEvent.obtain(event);
            cancel.setAction(MotionEvent.ACTION_CANCEL);
            super.dispatchTouchEvent(cancel);
            cancel.recycle();
        }
        detector.onTouchEvent(event);
        if (multiTouch) return true;
        return super.dispatchTouchEvent(event);
    }

    @Override protected void dispatchDraw(Canvas canvas) {
        int saved = canvas.save();
        float preview = pendingZoom / zoom;
        canvas.scale(preview, preview, focusX, focusY);
        super.dispatchDraw(canvas);
        canvas.restoreToCount(saved);
    }
}
