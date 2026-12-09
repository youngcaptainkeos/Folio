package io.folioreader.mobile;

import android.content.Context;
import android.graphics.Canvas;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.ViewConfiguration;

import java.util.function.IntConsumer;
import android.widget.ListView;

final class ZoomListView extends ListView {
    interface ZoomListener {
        void zoomTo(float scale, float focusX, float focusY);
    }

    private final ScaleGestureDetector detector;
    private final IntConsumer pan;
    private final int slop;
    private boolean multiTouch;
    private boolean panning;
    private boolean vertical;
    private boolean drawing, hands, drawGesture, penGesture;
    private float centerX, centerY;

    void setDrawInput(boolean drawing, boolean hands) {
        this.drawing = drawing;
        this.hands = hands;
    }
    private float downX, downY, lastX;
    private float zoom;
    private float pendingZoom;
    private float focusX;
    private float focusY;

    ZoomListView(Context context, float zoom, ZoomListener listener, IntConsumer pan) {
        super(context);
        this.pan = pan;
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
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

    private void cancelListGesture(MotionEvent event) {
        MotionEvent cancel = MotionEvent.obtain(event);
        cancel.setAction(MotionEvent.ACTION_CANCEL);
        super.dispatchTouchEvent(cancel);
        cancel.recycle();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            multiTouch = panning = vertical = false;
            penGesture = drawing && SlideInk.stylus(event);
            drawGesture = drawing && (hands || penGesture);
            downX = lastX = event.getX();
            downY = event.getY();
        } else if (action == MotionEvent.ACTION_POINTER_DOWN && !multiTouch && !penGesture) {
            multiTouch = true;
            centerX = (event.getX(0) + event.getX(1)) / 2;
            centerY = (event.getY(0) + event.getY(1)) / 2;
            if (!panning) cancelListGesture(event);
        }
        if (!penGesture) detector.onTouchEvent(event);
        if (multiTouch) {
            if (drawing && action == MotionEvent.ACTION_MOVE && event.getPointerCount() == 2) {
                float x = (event.getX(0) + event.getX(1)) / 2;
                float y = (event.getY(0) + event.getY(1)) / 2;
                pan.accept(Math.round(centerX - x));
                scrollListBy(Math.round(centerY - y));
                centerX = x;
                centerY = y;
            }
            return true;
        }
        if (zoom > 1 && !drawGesture && action == MotionEvent.ACTION_MOVE && !vertical) {
            float x = event.getX();
            if (!panning) {
                float horizontal = Math.abs(x - downX);
                float height = Math.abs(event.getY() - downY);
                if (horizontal > slop && horizontal > height) {
                    panning = true;
                    cancelListGesture(event);
                } else if (height > slop) {
                    vertical = true;
                }
            }
            if (panning) {
                int distance = Math.round(lastX - x);
                if (distance != 0) {
                    pan.accept(distance);
                    lastX -= distance;
                }
                return true;
            }
        }
        return panning || super.dispatchTouchEvent(event);
    }

    @Override protected void dispatchDraw(Canvas canvas) {
        int saved = canvas.save();
        float preview = pendingZoom / zoom;
        canvas.scale(preview, preview, focusX, focusY);
        super.dispatchDraw(canvas);
        canvas.restoreToCount(saved);
    }
}
