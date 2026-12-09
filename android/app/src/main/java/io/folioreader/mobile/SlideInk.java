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


    static boolean stylus(MotionEvent event) {
        int tool = event.getToolType(0);
        return tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER;
    }

    static int color(String ink, boolean light) {
        switch (ink) {
            case "blue": return 0xff3478ef;
            case "red": return 0xffe54b58;
            case "gold": return 0xffedaa20;
            case "lime": return light ? 0xff45328f : 0xffa8bc56;
            case "violet": return light ? 0xff649131 : 0xffad88d7;
            case "aqua": return light ? 0xff8f3232 : 0xff61b5b5;
            case "amber": return light ? 0xff2c5595 : 0xffcb9c50;
            default: return 0xff171717;
        }
    }

    static int tint(String ink, int alpha, boolean light) {
        return (color(ink, light) & 0x00ffffff) | (alpha << 24);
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

    static int defaultSize(String tool) {
        if ("eraser".equals(tool)) return 28;
        if ("highlighter".equals(tool)) return 16;
        return 4;
    }

    interface Segment {
        void add(PointF start, PointF control, PointF end);
    }

    static void segments(List<PointF> points, Segment visit) {
        PointF start = points.get(0);
        for (int i = 1; i < points.size() - 1; i++) {
            PointF control = points.get(i), next = points.get(i + 1);
            PointF end = new PointF((control.x + next.x) / 2, (control.y + next.y) / 2);
            visit.add(start, control, end);
            start = end;
        }
        visit.add(start, null, points.get(points.size() - 1));
    }

    private static double distance(PointF a, PointF b, float aspect) {
        return Math.hypot(a.x - b.x, (a.y - b.y) * aspect);
    }

    static void sample(List<PointF> points, float aspect, float step, Consumer<PointF> visit) {
        if (points.isEmpty()) return;
        visit.accept(points.get(0));
        segments(points, (start, control, end) -> {
            double length = control == null ? distance(start, end, aspect)
                    : distance(start, control, aspect) + distance(control, end, aspect);
            int count = (int) Math.ceil(length / step);
            for (int i = 1; i <= count; i++) {
                float t = (float) i / count, u = 1 - t;
                if (control == null) {
                    visit.accept(new PointF(u * start.x + t * end.x, u * start.y + t * end.y));
                } else {
                    visit.accept(new PointF(u * u * start.x + 2 * t * u * control.x + t * t * end.x,
                            u * u * start.y + 2 * t * u * control.y + t * t * end.y));
                }
            }
        });
    }

    private static long cell(int x, int y) {
        return ((long) x << 32) | (y & 0xffffffffL);
    }

    static Predicate<PointF> eraser(List<PointF> trail, float aspect, float radius) {
        Map<Long, List<PointF>> cells = new HashMap<>();
        sample(trail, aspect, radius / 2, point -> {
            float y = point.y * aspect;
            cells.computeIfAbsent(cell((int) (point.x / radius), (int) (y / radius)),
                    ignored -> new ArrayList<>()).add(new PointF(point.x, y));
        });
        return point -> {
            float y = point.y * aspect;
            int xCell = (int) (point.x / radius), yCell = (int) (y / radius);
            for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) {
                List<PointF> near = cells.get(cell(xCell + dx, yCell + dy));
                if (near == null) continue;
                for (PointF spot : near) {
                    if (Math.hypot(spot.x - point.x, spot.y - y) <= radius) return true;
                }
            }
            return false;
        };
    }
}
