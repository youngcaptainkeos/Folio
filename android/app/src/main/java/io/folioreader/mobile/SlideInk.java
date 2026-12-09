package io.folioreader.mobile;

import android.graphics.PointF;
import android.view.MotionEvent;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Predicate;

final class SlideInk {
    static final int MAX_POINTS = 4000;
    private static final float RADIUS = .014f;

    static boolean stylus(MotionEvent event) {
        int tool = event.getToolType(0);
        return tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER;
    }

    static int color(String ink) {
        switch (ink) {
            case "blue": return 0xff3478ef;
            case "red": return 0xffe54b58;
            case "gold": return 0xffedaa20;
            default: return 0xff171717;
        }
    }

    static int tint(String ink, int alpha) {
        return (color(ink) & 0x00ffffff) | (alpha << 24);
    }

    static JSONArray encode(List<PointF> points) throws JSONException {
        JSONArray data = new JSONArray();
        for (PointF point : points) data.put(new JSONArray().put((double) point.x).put((double) point.y));
        return data;
    }

    static List<PointF> decode(JSONArray data) {
        List<PointF> points = new ArrayList<>();
        if (data == null) return points;
        for (int i = 0; i < Math.min(data.length(), MAX_POINTS); i++) {
            JSONArray point = data.optJSONArray(i);
            if (point == null) continue;
            float x = (float) point.optDouble(0), y = (float) point.optDouble(1);
            if (x >= 0 && x <= 1 && y >= 0 && y <= 1) points.add(new PointF(x, y));
        }
        return points;
    }

    static void sample(List<PointF> points, float aspect, Consumer<PointF> visit) {
        if (points.isEmpty()) return;
        visit.accept(points.get(0));
        for (int i = 1; i < points.size(); i++) {
            PointF a = points.get(i - 1), b = points.get(i);
            float dx = b.x - a.x, dy = b.y - a.y;
            int count = (int) Math.ceil(Math.hypot(dx, dy * aspect) / (RADIUS / 2));
            for (int step = 1; step <= count; step++) {
                visit.accept(new PointF(a.x + dx * step / count, a.y + dy * step / count));
            }
        }
    }

    private static long cell(int x, int y) {
        return ((long) x << 32) | (y & 0xffffffffL);
    }

    static Predicate<PointF> eraser(List<PointF> trail, float aspect) {
        Map<Long, List<PointF>> cells = new HashMap<>();
        sample(trail, aspect, point -> {
            float y = point.y * aspect;
            cells.computeIfAbsent(cell((int) (point.x / RADIUS), (int) (y / RADIUS)),
                    ignored -> new ArrayList<>()).add(new PointF(point.x, y));
        });
        return point -> {
            float y = point.y * aspect;
            int xCell = (int) (point.x / RADIUS), yCell = (int) (y / RADIUS);
            for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) {
                List<PointF> near = cells.get(cell(xCell + dx, yCell + dy));
                if (near == null) continue;
                for (PointF spot : near) {
                    if (Math.hypot(spot.x - point.x, spot.y - y) <= RADIUS) return true;
                }
            }
            return false;
        };
    }
}
