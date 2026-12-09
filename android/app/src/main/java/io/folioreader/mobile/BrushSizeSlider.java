package io.folioreader.mobile;

import android.animation.ValueAnimator;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.widget.SeekBar;

final class BrushSizeSlider extends SeekBar {
    private final FolioStyle style;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean holding;
    private float position = -1;
    private float emphasis;
    private long lastDraw;
    private long pressTime;

    BrushSizeSlider(FolioStyle style) {
        super(style.activity);
        this.style = style;
        setLayoutDirection(LAYOUT_DIRECTION_LTR);
        setPadding(style.dp(8), 0, style.dp(8), 0);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                holding = isEnabled();
                pressTime = SystemClock.uptimeMillis();
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                holding = false;
                break;
            default: break;
        }
        invalidate();
        return super.onTouchEvent(event);
    }

    @Override protected synchronized void onDraw(Canvas canvas) {
        long now = SystemClock.uptimeMillis();
        float target = (float) (getProgress() - getMin()) / Math.max(1, getMax() - getMin());
        boolean animate = ValueAnimator.areAnimatorsEnabled();
        long elapsed = Math.max(1, now - lastDraw);
        float step = (float) (1 - Math.exp(-elapsed / (holding ? 34.0 : 70.0)));
        float targetEmphasis = holding ? 1 : 0;
        if (!animate || position < 0) position = target;
        else position += (target - position) * step;
        emphasis = animate ? emphasis + (targetEmphasis - emphasis) * step : targetEmphasis;
        lastDraw = now;

        float left = getPaddingLeft(), right = getWidth() - getPaddingRight();
        if (right <= left) return;
        float center = getHeight() / 2f;
        float half = style.dp(2) + emphasis * style.dp(3);
        float handle = left + (right - left) * position;
        int accent = style.color("accent"), aux = style.color("aux");

        paint.setColor(style.color("line"));
        paint.setAlpha(isEnabled() ? 255 : 115);
        canvas.drawRoundRect(left, center - half, right, center + half, half, half, paint);
        paint.setShader(new LinearGradient(left, center, right, center, accent, aux, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(left, center - half, handle, center + half, half, half, paint);
        paint.setShader(null);
        if (holding && animate && handle > left) {
            float beam = left + (handle - left) * ((now - pressTime) % 850L) / 850f;
            float spread = style.dp(14);
            paint.setShader(new LinearGradient(beam - spread, center, beam + spread, center,
                    new int[]{0x00ffffff, 0x99ffffff, 0x00ffffff}, null, Shader.TileMode.CLAMP));
            canvas.drawRoundRect(left, center - half, handle, center + half, half, half, paint);
            paint.setShader(null);
        }
        if (emphasis > .02f || isFocused()) {
            paint.setColor(aux);
            paint.setAlpha(isFocused() ? 96 : (int) (110 * emphasis));
            canvas.drawCircle(handle, center, style.dp(10) + emphasis * style.dp(6), paint);
        }
        paint.setColor(aux);
        paint.setAlpha(isEnabled() ? 255 : 115);
        canvas.drawCircle(handle, center, style.dp(6) + emphasis * style.dp(4), paint);
        paint.setColor(style.color("accent-ink"));
        paint.setAlpha(isEnabled() ? 255 : 115);
        canvas.drawCircle(handle, center, style.dp(4) + emphasis * style.dp(2), paint);

        if (animate && (holding || Math.abs(target - position) > .0005f ||
                Math.abs(targetEmphasis - emphasis) > .01f)) postInvalidateOnAnimation();
    }
}
