package io.folioreader.mobile;

import android.content.Context;
import android.graphics.PointF;
import android.graphics.RectF;

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.io.MemoryUsageSetting;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle;
import com.tom_roush.pdfbox.text.PDFTextStripper;
import com.tom_roush.pdfbox.text.TextPosition;

import org.json.JSONArray;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

final class PdfTextSelection extends PDFTextStripper {
    private static final class Word {
        final String text;
        final RectF rect;
        final int line;

        Word(String text, RectF rect, int line) {
            this.text = text;
            this.rect = rect;
            this.line = line;
        }
    }

    private final List<Word> words = new ArrayList<>();
    private final StringBuilder text = new StringBuilder();
    private final RectF bounds = new RectF();
    private int line;
    private final float width, height;

    private PdfTextSelection(PDPage page, int number) throws IOException {
        PDRectangle crop = page.getCropBox();
        boolean turned = Math.floorMod(page.getRotation(), 180) == 90;
        width = turned ? crop.getHeight() : crop.getWidth();
        height = turned ? crop.getWidth() : crop.getHeight();
        setSortByPosition(true);
        setStartPage(number);
        setEndPage(number);
    }

    static final class Result {
        final JSONArray rects = new JSONArray();
        final String quote;
        Result(String quote) { this.quote = quote; }
    }

    static Result select(Context context, File file, int number, PointF start, PointF end) throws Exception {
        PDFBoxResourceLoader.init(context.getApplicationContext());
        try (PDDocument document = PDDocument.load(file, MemoryUsageSetting.setupMixed(16 * 1024 * 1024))) {
            PdfTextSelection extractor = new PdfTextSelection(document.getPage(number - 1), number);
            extractor.getText(document);
            extractor.finishWord();
            return extractor.range(start, end);
        }
    }

    @Override protected void writeString(String value, List<TextPosition> positions) {
        for (TextPosition position : positions) {
            String unicode = position.getUnicode();
            if (unicode == null || unicode.trim().isEmpty()) {
                finishWord();
                continue;
            }
            float x = position.getX() / width, y = position.getY() / height;
            float w = position.getWidth() / width, h = position.getHeight() / height;
            RectF glyph = new RectF(x, y - h, x + w, y + h * .2f);
            if (text.length() == 0) bounds.set(glyph);
            else bounds.union(glyph);
            text.append(unicode);
        }
    }

    @Override protected void writeWordSeparator() {
        finishWord();
    }

    @Override protected void writeLineSeparator() {
        finishWord();
        line++;
    }

    private void finishWord() {
        if (text.length() == 0) return;
        if (bounds.intersect(0, 0, 1, 1)) words.add(new Word(text.toString(), new RectF(bounds), line));
        text.setLength(0);
    }

    private int closest(PointF point, boolean requireNear) {
        int closest = -1;
        double best = requireNear ? Math.pow(.025 * width, 2) : Double.POSITIVE_INFINITY;
        for (int i = 0; i < words.size(); i++) {
            RectF rect = words.get(i).rect;
            float dx = Math.max(0, Math.max(rect.left - point.x, point.x - rect.right)) * width;
            float dy = Math.max(0, Math.max(rect.top - point.y, point.y - rect.bottom)) * height;
            double score = dx * dx + 3 * dy * dy;
            if (score < best) {
                best = score;
                closest = i;
            }
        }
        return closest;
    }

    private Result range(PointF start, PointF end) throws Exception {
        int a = closest(start, true), b = closest(end, false);
        if (a < 0 || b < 0) return null;
        StringBuilder quote = new StringBuilder();
        List<RectF> lines = new ArrayList<>();
        int lastLine = -1;
        for (int i = Math.min(a, b); i <= Math.max(a, b) && lines.size() < 4000; i++) {
            Word word = words.get(i);
            if (quote.length() < 24000) {
                if (quote.length() > 0) quote.append(' ');
                quote.append(word.text, 0, Math.min(word.text.length(), 24000 - quote.length()));
            }
            if (word.line != lastLine) lines.add(new RectF(word.rect));
            else lines.get(lines.size() - 1).union(word.rect);
            lastLine = word.line;
        }
        Result result = new Result(quote.toString());
        for (RectF rect : lines) result.rects.put(new JSONArray().put(rect.left).put(rect.top)
                .put(rect.width()).put(rect.height()));
        return result;
    }
}
