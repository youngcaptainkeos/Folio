package io.folioreader.mobile;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

final class PdfDeckSequence {
    static final class Deck {
        final StudyLibrary.Document document;
        final File file;
        final float[] ratios;
        final int first;

        Deck(StudyLibrary.Document document, File file, float[] ratios, int first) {
            this.document = document;
            this.file = file;
            this.ratios = ratios;
            this.first = first;
        }

        int count() {
            return ratios.length;
        }
    }

    private final List<Deck> decks = new ArrayList<>();
    private int count;

    void add(StudyLibrary.Document document, File file, float[] ratios) {
        if (ratios.length == 0) return;
        decks.add(new Deck(document, file, ratios, count));
        count += ratios.length;
    }

    int count() {
        return count;
    }

    List<Deck> decks() {
        return java.util.Collections.unmodifiableList(decks);
    }

    Deck forDocument(StudyLibrary.Document document) {
        for (Deck deck : decks) {
            if (deck.document == document) return deck;
        }
        return null;
    }

    Deck at(int position) {
        if (position < 0 || position >= count) throw new IndexOutOfBoundsException("Page " + position);
        int low = 0;
        int high = decks.size() - 1;
        while (low < high) {
            int middle = (low + high + 1) / 2;
            if (decks.get(middle).first <= position) low = middle;
            else high = middle - 1;
        }
        return decks.get(low);
    }

    static int position(Deck deck, int page) {
        return deck.first + Math.max(0, Math.min(deck.count() - 1, page - 1));
    }
}
