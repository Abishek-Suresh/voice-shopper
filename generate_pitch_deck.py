#!/usr/bin/env python3
"""Generate Voice Shopper hackathon pitch deck PDF (true landscape 16:9)."""

from pathlib import Path

from fpdf import FPDF

OUT = Path(__file__).resolve().parent / "Voice-Shopper-Pitch-Deck.pdf"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

# True landscape page: do NOT use orientation="L" with a custom tuple —
# fpdf swaps the pair and you get portrait 540x960 with clipped text.
PAGE_W, PAGE_H = 960, 540

INK = (18, 32, 40)
TEAL = (12, 110, 108)
TEAL_DEEP = (8, 72, 70)
CREAM = (248, 246, 241)
MUTED = (90, 104, 108)
ACCENT = (232, 120, 48)
WHITE = (255, 255, 255)
LINE = (220, 226, 224)

LEFT = 44
CONTENT_W = 872
TOTAL = 7


class Deck(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="pt", format=(PAGE_W, PAGE_H))
        self.set_auto_page_break(False)
        self.add_font("Body", "", FONT)
        self.add_font("Body", "B", FONT_BOLD)

    def new_slide(self, number, eyebrow=""):
        self.add_page()
        assert abs(self.w - PAGE_W) < 1 and abs(self.h - PAGE_H) < 1, (self.w, self.h)
        self.set_fill_color(*CREAM)
        self.rect(0, 0, PAGE_W, PAGE_H, "F")
        self.set_fill_color(*TEAL_DEEP)
        self.rect(0, 0, 14, PAGE_H, "F")
        self.set_fill_color(*TEAL)
        self.rect(14, 0, 5, PAGE_H, "F")
        self.set_font("Body", "", 9)
        self.set_text_color(*MUTED)
        self.set_xy(LEFT, PAGE_H - 24)
        self.cell(700, 12, "Voice Shopper  |  Scaler x Wispr Flow  |  India Runs on Voice")
        self.set_xy(PAGE_W - 70, PAGE_H - 24)
        self.cell(40, 12, f"{number} / {TOTAL}", align="R")
        if eyebrow:
            self.set_font("Body", "B", 10)
            self.set_text_color(*TEAL)
            self.set_xy(LEFT, 22)
            self.cell(CONTENT_W, 12, eyebrow.upper())

    def slide_title(self, lines, y=44):
        self.set_font("Body", "B", 28)
        self.set_text_color(*INK)
        for line in lines:
            self.set_xy(LEFT, y)
            self.cell(CONTENT_W, 32, line)
            y += 32
        return y + 8

    def paragraph(self, text, y, size=13, color=INK, width=CONTENT_W, leading=18):
        self.set_font("Body", "", size)
        self.set_text_color(*color)
        self.set_xy(LEFT, y)
        self.multi_cell(width, leading, text)
        return self.get_y()

    def bullets(self, items, y, size=12, leading=17, gap=8):
        for item in items:
            self.set_font("Body", "B", size)
            self.set_text_color(*TEAL)
            self.set_xy(LEFT, y)
            self.cell(14, leading, "-")
            self.set_font("Body", "", size)
            self.set_text_color(*INK)
            self.set_xy(LEFT + 14, y)
            self.multi_cell(CONTENT_W - 14, leading, item)
            y = self.get_y() + gap
        return y

    def card(self, x, y, w, h, title, lines):
        self.set_fill_color(*WHITE)
        self.set_draw_color(*LINE)
        self.rect(x, y, w, h, "DF")
        self.set_fill_color(*TEAL)
        self.rect(x, y, 4, h, "F")
        self.set_font("Body", "B", 12)
        self.set_text_color(*INK)
        self.set_xy(x + 12, y + 12)
        self.multi_cell(w - 24, 15, title)
        ty = self.get_y() + 6
        self.set_font("Body", "", 10)
        self.set_text_color(*MUTED)
        for line in lines:
            self.set_xy(x + 12, ty)
            self.multi_cell(w - 24, 13, line)
            ty = self.get_y() + 5
            if ty > y + h - 10:
                break


def build():
    pdf = Deck()

    # 1 — Title
    pdf.add_page()
    assert abs(pdf.w - PAGE_W) < 1 and abs(pdf.h - PAGE_H) < 1, (pdf.w, pdf.h)
    pdf.set_fill_color(*TEAL_DEEP)
    pdf.rect(0, 0, PAGE_W, PAGE_H, "F")
    pdf.set_fill_color(*TEAL)
    pdf.rect(0, 0, 10, PAGE_H, "F")
    pdf.set_fill_color(*ACCENT)
    pdf.rect(10, 0, 4, PAGE_H, "F")
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(180, 220, 215)
    pdf.set_xy(48, 70)
    pdf.cell(860, 16, "SCALER  x  WISPR FLOW   |   INDIA RUNS ON VOICE")
    pdf.set_font("Body", "B", 48)
    pdf.set_text_color(*WHITE)
    pdf.set_xy(48, 110)
    pdf.cell(860, 54, "Voice Shopper")
    pdf.set_font("Body", "", 16)
    pdf.set_text_color(200, 230, 225)
    pdf.set_xy(48, 180)
    pdf.multi_cell(
        860,
        24,
        "A voice-first supermarket assistant that finds the aisle, checks stock,\n"
        "builds the bill, and never invents a location.",
    )
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(*ACCENT)
    pdf.set_xy(48, 260)
    pdf.cell(400, 16, "HACKATHON PITCH DECK")
    pdf.set_font("Body", "", 13)
    pdf.set_text_color(170, 200, 196)
    pdf.set_xy(48, 290)
    pdf.multi_cell(
        860,
        20,
        "Problem  |  Users  |  Dependencies  |  Launch plan\n"
        "Live: voice-shopper-production.up.railway.app",
    )
    pdf.set_font("Body", "", 10)
    pdf.set_text_color(140, 170, 166)
    pdf.set_xy(48, PAGE_H - 36)
    pdf.cell(500, 12, "Prototype  |  No API key required for the core demo")
    pdf.set_xy(PAGE_W - 70, PAGE_H - 36)
    pdf.cell(40, 12, f"1 / {TOTAL}", align="R")

    # 2 — Problem
    pdf.new_slide(2, "01  ·  The problem")
    y = pdf.slide_title(["Big stores. Small phones.", "Voice is how India already shops."])
    y = pdf.paragraph(
        "In large Indian supermarkets, shoppers hunt for staples across languages and crowded aisles. "
        "Most apps ask them to type and search — while they hold a basket and speak Tamil, Hindi, or English.",
        y,
        size=13,
        leading=18,
    )
    y = pdf.bullets(
        [
            "Finding an item means walking the floor or asking staff — not opening another menu.",
            "A wrong aisle or out-of-date stock answer wastes the trip.",
            "Mixed-language speech (vengayam / pyaaz / onion) breaks keyword search and English-only bots.",
            "Checkout is spoken first (billil serthudunga / haan) long before a tap on Pay.",
        ],
        y + 10,
        size=12,
        leading=16,
        gap=6,
    )
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(*ACCENT)
    pdf.set_xy(LEFT, min(y + 8, PAGE_H - 48))
    pdf.cell(CONTENT_W, 16, "Voice is the interface. The catalog must stay the source of truth.")

    # 3 — Users
    pdf.new_slide(3, "02  ·  Users")
    pdf.slide_title(["Who this is for"])
    card_y, card_h = 100, 360
    gap = 16
    card_w = (CONTENT_W - 2 * gap) / 3
    pdf.card(
        LEFT,
        card_y,
        card_w,
        card_h,
        "Primary — In-store shoppers",
        [
            "Adults doing weekly groceries in large-format stores.",
            "Speak Tamil, Hindi, English — or mix them mid-trip.",
            "Want place + stock now, not a typing session.",
            "Need a running bill and a scan-to-pay UPI path.",
        ],
    )
    pdf.card(
        LEFT + card_w + gap,
        card_y,
        card_w,
        card_h,
        "Secondary — Store teams",
        [
            "Floor staff who answer \"where is...?\" throughout the shift.",
            "Need honest answers: no fake aisles, no out-of-stock directions.",
            "Later: one catalog feed shared with voice and POS.",
        ],
    )
    pdf.card(
        LEFT + 2 * (card_w + gap),
        card_y,
        card_w,
        card_h,
        "Why offline still wins",
        [
            "Food and grocery is ~98% offline by value (FY2025, 1Lattice).",
            "Online is ~2% — mostly urban quick commerce.",
            "Mintel: most still prefer in-store for fresh goods.",
            "Not a Blinkit rival — built for the aisle trip.",
        ],
    )

    # 4 — What we built
    pdf.new_slide(4, "03  ·  What we built")
    y = pdf.slide_title(["Speak the list. Trust the aisle."])
    y = pdf.bullets(
        [
            "Listens on open — no talk button. English-only or bilingual Tamil/Hindi replies.",
            "Catalog-backed place, price, and stock; store map highlights the spoken aisle.",
            "Handles variants (milk, tomato), quantity, confirm, bill, and UPI QR for the total.",
            "Runs fully with no API key — local intents over the catalog.",
        ],
        y,
        size=12,
        leading=16,
        gap=6,
    )
    pdf.card(
        LEFT,
        y + 6,
        CONTENT_W,
        160,
        "Demo proof points",
        [
            "Path A (Tamil): vengayam -> 2 kg -> billil serthudunga -> UPI updates.",
            "Path B (Hindi): pyaaz kahan hai -> do kilo -> haan -> bill.",
            "Out of stock (papaya) and unknown items (mango) never invent an aisle.",
            "Live: https://voice-shopper-production.up.railway.app/",
        ],
    )

    # 5 — Depends on
    pdf.new_slide(5, "04  ·  What it depends on")
    pdf.slide_title(["Dependencies that keep the demo honest"])
    card_y, card_h = 100, 360
    gap = 16
    card_w = (CONTENT_W - 2 * gap) / 3
    pdf.card(
        LEFT,
        card_y,
        card_w,
        card_h,
        "Must have (today)",
        [
            "Chrome + microphone (Web Speech).",
            "Product catalog as source of truth (place, price, stock, aliases).",
            "HTTPS host (Railway) so the mic is allowed.",
            "Local intent matching in the browser.",
        ],
    )
    pdf.card(
        LEFT + card_w + gap,
        card_y,
        card_w,
        card_h,
        "Nice to have",
        [
            "Clearer Tamil / Hindi / English spoken replies (neural or browser voices).",
            "Optional LLM only when speech is mangled — still reads place from catalog tools.",
            "Stronger India-language speech recognition later.",
        ],
    )
    pdf.card(
        LEFT + 2 * (card_w + gap),
        card_y,
        card_w,
        card_h,
        "Not required to demo",
        [
            "No API key for core intelligence.",
            "No GPS or live indoor map.",
            "No staff login or POS sync yet.",
        ],
    )

    # 6 — Launch plan
    pdf.new_slide(6, "05  ·  Launch plan")
    pdf.slide_title(["From hackathon to one real store"])
    steps = [
        ("Now", "Judge-ready demo live: Tamil + Hindi paths, honest catalog answers, no secrets."),
        ("Week 1-2", "Pilot one store: load real SKUs and bay locations; refresh stock on a short loop."),
        ("Month 1", "Harden Tamil/Hindi speech; keep catalog as the only map; gather floor-staff feedback."),
        ("Month 2-3", "Send confirmed bill lines to POS / UPI collect; support more than one store."),
        ("Scale", "Same voice UX on live inventory and store layout — LLM for talk, tools for the aisle."),
    ]
    y = 105
    for label, text in steps:
        pdf.set_fill_color(*TEAL)
        pdf.rect(LEFT, y, 92, 26, "F")
        pdf.set_font("Body", "B", 10)
        pdf.set_text_color(*WHITE)
        pdf.set_xy(LEFT, y + 6)
        pdf.cell(92, 14, label, align="C")
        pdf.set_font("Body", "", 12)
        pdf.set_text_color(*INK)
        pdf.set_xy(LEFT + 104, y + 4)
        pdf.multi_cell(CONTENT_W - 104, 16, text)
        y += 48

    # 7 — Close
    pdf.new_slide(7, "06  ·  Ask")
    y = pdf.slide_title(["India already runs on voice.", "Let the aisle answer back."])
    y = pdf.paragraph(
        "Voice Shopper turns speech into a trusted store walk: find, check stock, bill, pay — "
        "with the catalog as the only map of the floor.",
        y,
        size=14,
        leading=20,
    )
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(*TEAL)
    pdf.set_xy(LEFT, y + 16)
    pdf.cell(CONTENT_W, 16, "Try it")
    pdf.set_font("Body", "", 13)
    pdf.set_text_color(*INK)
    pdf.set_xy(LEFT, y + 36)
    pdf.cell(CONTENT_W, 18, "https://voice-shopper-production.up.railway.app/")
    pdf.set_xy(LEFT, y + 56)
    pdf.cell(CONTENT_W, 18, "Repo: github.com/Abishek-Suresh/voice-shopper")
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(*ACCENT)
    pdf.set_xy(LEFT, y + 96)
    pdf.multi_cell(CONTENT_W, 16, "Ask: one store pilot + catalog feed. Speech stays the interface.")
    pdf.set_font("Body", "", 11)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(LEFT, y + 124)
    pdf.multi_cell(
        CONTENT_W,
        15,
        "Open in Chrome -> allow mic -> say vengayam or pyaaz kahan hai. No talk button. No API key.",
    )

    pdf.output(str(OUT))
    print(f"Wrote {OUT}  page={pdf.w:.0f}x{pdf.h:.0f}")


if __name__ == "__main__":
    build()
