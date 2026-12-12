#!/usr/bin/env python3
"""Pitch deck: Voice Shopper, round 2 compared with the latest build.

Landscape 16:9. Does not print the latest shop address.
"""

from pathlib import Path

from fpdf import FPDF

OUT = Path(__file__).resolve().parent / "Voice-Shopper-Pitch-Deck-Latest.pdf"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

PAGE_W, PAGE_H = 960, 540

INK = (30, 57, 50)
GREEN = (0, 117, 74)
GREEN_DEEP = (0, 98, 65)
CREAM = (242, 240, 235)
MUTED = (51, 67, 61)
GOLD = (138, 106, 47)
WHITE = (255, 255, 255)
LINE = (223, 196, 157)
CARD = (255, 252, 247)

LEFT = 44
CONTENT_W = 872
TOTAL = 8


class Deck(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="pt", format=(PAGE_W, PAGE_H))
        self.set_auto_page_break(False)
        self.add_font("Body", "", FONT)
        self.add_font("Body", "B", FONT_BOLD)

    def new_slide(self, number, eyebrow=""):
        self.add_page()
        self.set_fill_color(*CREAM)
        self.rect(0, 0, PAGE_W, PAGE_H, "F")
        self.set_fill_color(*GREEN_DEEP)
        self.rect(0, 0, 14, PAGE_H, "F")
        self.set_fill_color(*GOLD)
        self.rect(14, 0, 4, PAGE_H, "F")
        self.set_font("Body", "", 9)
        self.set_text_color(*MUTED)
        self.set_xy(LEFT, PAGE_H - 24)
        self.cell(700, 12, "Voice Shopper  |  Scaler x Wispr  |  India runs on voice")
        self.set_xy(PAGE_W - 80, PAGE_H - 24)
        self.cell(40, 12, f"{number} / {TOTAL}", align="R")
        if eyebrow:
            self.set_font("Body", "B", 10)
            self.set_text_color(*GREEN)
            self.set_xy(LEFT, 22)
            self.cell(CONTENT_W, 12, eyebrow.upper())

    def slide_title(self, lines, y=46):
        self.set_font("Body", "B", 28)
        self.set_text_color(*INK)
        for line in lines:
            self.set_xy(LEFT, y)
            self.cell(CONTENT_W, 32, line)
            y += 34
        return y + 6

    def paragraph(self, text, y, size=14, color=INK, width=CONTENT_W, leading=20):
        self.set_font("Body", "", size)
        self.set_text_color(*color)
        self.set_xy(LEFT, y)
        self.multi_cell(width, leading, text)
        return self.get_y()

    def card(self, x, y, w, h, title, lines, bar=GREEN):
        self.set_fill_color(*CARD)
        self.set_draw_color(*LINE)
        self.rect(x, y, w, h, "DF")
        self.set_fill_color(*bar)
        self.rect(x, y, 4, h, "F")
        self.set_font("Body", "B", 13)
        self.set_text_color(*INK)
        self.set_xy(x + 16, y + 12)
        self.multi_cell(w - 28, 16, title)
        ty = self.get_y() + 6
        self.set_font("Body", "", 11)
        self.set_text_color(*MUTED)
        for line in lines:
            self.set_xy(x + 16, ty)
            self.multi_cell(w - 28, 14, line)
            ty = self.get_y() + 4

    def pair(self, y, label, before, after):
        self.set_fill_color(*WHITE)
        self.set_draw_color(*LINE)
        self.rect(LEFT, y, CONTENT_W, 52, "DF")
        self.set_fill_color(*GREEN)
        self.rect(LEFT, y, 4, 52, "F")
        self.set_font("Body", "B", 11)
        self.set_text_color(*GREEN)
        self.set_xy(LEFT + 16, y + 8)
        self.cell(140, 14, label.upper())
        self.set_font("Body", "", 11)
        self.set_text_color(*MUTED)
        self.set_xy(LEFT + 16, y + 26)
        self.cell(400, 14, before)
        self.set_font("Body", "B", 11)
        self.set_text_color(*INK)
        self.set_xy(LEFT + 440, y + 26)
        self.cell(410, 14, after)


def build():
    pdf = Deck()

    # 1 — Title
    pdf.add_page()
    pdf.set_fill_color(*GREEN_DEEP)
    pdf.rect(0, 0, PAGE_W, PAGE_H, "F")
    pdf.set_fill_color(*GREEN)
    pdf.rect(0, 0, 10, PAGE_H, "F")
    pdf.set_fill_color(*GOLD)
    pdf.rect(10, 0, 4, PAGE_H, "F")
    pdf.set_font("Body", "B", 12)
    pdf.set_text_color(186, 214, 196)
    pdf.set_xy(48, 64)
    pdf.cell(860, 16, "SCALER  x  WISPR    |    INDIA RUNS ON VOICE")
    pdf.set_font("Body", "B", 46)
    pdf.set_text_color(*WHITE)
    pdf.set_xy(48, 108)
    pdf.cell(860, 52, "Voice Shopper")
    pdf.set_font("Body", "", 18)
    pdf.set_text_color(214, 228, 216)
    pdf.set_xy(48, 176)
    pdf.multi_cell(780, 26, "Round 2 found the aisle.\nThe latest build walks you through the store.")
    pdf.set_font("Body", "B", 13)
    pdf.set_text_color(203, 162, 88)
    pdf.set_xy(48, 268)
    pdf.cell(700, 18, "FROM THE ROUND 2 DEMO  TO  THE LATEST BUILD")
    pdf.set_font("Body", "", 14)
    pdf.set_text_color(196, 214, 198)
    pdf.set_xy(48, 310)
    pdf.multi_cell(
        760,
        22,
        "A bigger floor. More sections. A real grocery list.\nA calmer screen the shopper and the owner can both use.",
    )
    pdf.set_font("Body", "", 11)
    pdf.set_text_color(150, 176, 158)
    pdf.set_xy(48, PAGE_H - 40)
    pdf.cell(500, 14, "The catalog is still the only aisle, price, and stock.")
    pdf.set_xy(PAGE_W - 80, PAGE_H - 40)
    pdf.cell(40, 14, f"1 / {TOTAL}", align="R")

    # 2 — Same job
    pdf.new_slide(2, "The job did not change")
    y = pdf.slide_title(["People still shop by speaking."])
    y = pdf.paragraph(
        "In a large Indian supermarket the shopper is holding a basket. They ask for onion as vengayam, pyaaz, or savala. They should hear the right shelf, the real stock, and a bill they can trust.",
        y + 4,
        size=15,
        leading=22,
    )
    gap = 16
    card_w = (CONTENT_W - 2 * gap) / 3
    card_y = y + 22
    pdf.card(LEFT, card_y, card_w, 132, "Find it", ["Say the item.", "Hear the section.", "Do not get a made-up aisle."])
    pdf.card(LEFT + card_w + gap, card_y, card_w, 132, "Check it", ["If it is finished, say so.", "Do not send them walking", "to an empty shelf."])
    pdf.card(LEFT + 2 * (card_w + gap), card_y, card_w, 132, "Bill it", ["Ask how much.", "Add it only after a yes.", "Show the running total."])

    # 3 — Round 2
    pdf.new_slide(3, "Round 2  ·  what we already proved")
    pdf.slide_title(["A voice demo that told the truth."])
    gap = 16
    card_w = (CONTENT_W - gap) / 2
    top = 128
    pdf.card(
        LEFT,
        top,
        card_w,
        132,
        "You could shop by speaking",
        [
            "Tamil, Hindi, English, and Malayalam.",
            "No talk button. The mic stays open.",
            "A short yes stays in that language.",
        ],
    )
    pdf.card(
        LEFT + card_w + gap,
        top,
        card_w,
        132,
        "The aisle was honest",
        [
            "The spoken shelf lit up on a small map.",
            "Papaya, at zero stock, got no aisle.",
            "No API key was required.",
        ],
    )
    pdf.card(
        LEFT,
        top + 148,
        card_w,
        132,
        "The bill was simple",
        [
            "Yes added the line.",
            "The stock count on the shelf did not change.",
            "The bill showed a UPI code for the total.",
        ],
    )
    pdf.card(
        LEFT + card_w + gap,
        top + 148,
        card_w,
        132,
        "The shop was the screen",
        [
            "A short list: onion, milk, tomato,",
            "rice, bread, banana, papaya.",
            "There was no page for the owner.",
        ],
    )

    # 4 — Comparison, the main slide
    pdf.new_slide(4, "What changed")
    pdf.slide_title(["Round 2, then the latest build."])
    pdf.set_font("Body", "B", 11)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(LEFT + 16, 118)
    pdf.cell(400, 14, "ROUND 2")
    pdf.set_text_color(*GREEN)
    pdf.set_xy(LEFT + 440, 118)
    pdf.cell(400, 14, "LATEST BUILD")
    rows = [
        ("The floor", "One small map. The aisle lights up.", "A full store, with two entrances."),
        ("The walk", "No path on the floor.", "A line from your door to the shelf."),
        ("The list", "A short demo list.", "A full grocery shop, grouped by category."),
        ("The stock", "Yes adds the bill. Stock stays put.", "Yes takes that amount off the shelf."),
        ("The payment", "A UPI code on the bill.", "Say pay, or still scan the shop UPI."),
        ("The owner", "No owner page.", "Sign in, then edit price, stock, and UPI."),
    ]
    y = 140
    for label, before, after in rows:
        pdf.pair(y, label, before, after)
        y += 58

    # 5 — Bigger floor
    pdf.new_slide(5, "A bigger store")
    y = pdf.slide_title(["Eight sections, not one glowing aisle."])
    y = pdf.paragraph(
        "Round 2 could point at a shelf. The latest build is the shop itself: fresh produce and dairy across the top, then sections A to H, four checkout counters, and a left door and a right door.",
        y + 2,
        size=14,
        leading=20,
    )
    gap = 16
    card_w = (CONTENT_W - 2 * gap) / 3
    card_y = y + 18
    pdf.card(
        LEFT,
        card_y,
        card_w,
        148,
        "You name the door",
        ["The shop asks once:", "left entrance or right?", "Name it, and it does not ask again."],
    )
    pdf.card(
        LEFT + card_w + gap,
        card_y,
        card_w,
        148,
        "You see the walk",
        ["A line runs along the aisles", "to that product.", "It does not cut through the counters."],
    )
    pdf.card(
        LEFT + 2 * (card_w + gap),
        card_y,
        card_w,
        148,
        "A phone uses the same map",
        ["Same floor on a phone.", "You slide it sideways", "and follow the same route."],
        bar=GOLD,
    )


    # 6 — Catalog and languages
    pdf.new_slide(6, "More to buy, in more languages")
    pdf.slide_title(["From a dozen items to a grocery shop."])
    pdf.set_fill_color(*GREEN_DEEP)
    pdf.rect(LEFT, 128, 230, 150, "F")
    pdf.set_font("Body", "B", 36)
    pdf.set_text_color(*WHITE)
    pdf.set_xy(LEFT + 18, 148)
    pdf.cell(190, 40, "13")
    pdf.set_font("Body", "", 13)
    pdf.set_xy(LEFT + 18, 196)
    pdf.multi_cell(196, 18, "products in round 2\nonion, milk, rice, bread")
    pdf.set_font("Body", "B", 14)
    pdf.set_text_color(*GOLD)
    pdf.set_xy(LEFT + 236, 186)
    pdf.cell(48, 18, "to", align="C")
    pdf.set_fill_color(*GREEN)
    pdf.rect(LEFT + 290, 128, 230, 150, "F")
    pdf.set_font("Body", "B", 36)
    pdf.set_text_color(*WHITE)
    pdf.set_xy(LEFT + 308, 148)
    pdf.cell(190, 40, "95")
    pdf.set_font("Body", "", 13)
    pdf.set_xy(LEFT + 308, 196)
    pdf.multi_cell(196, 18, "products now\nproduce through household")
    pdf.set_font("Body", "", 13)
    pdf.set_text_color(*INK)
    pdf.set_xy(LEFT + 546, 148)
    pdf.multi_cell(
        310,
        18,
        "Vegetables, fruit, dairy,\nstaples, snacks, drinks,\npersonal care, home,\nand household goods.",
    )
    pdf.set_xy(LEFT, 304)
    pdf.set_font("Body", "", 14)
    pdf.multi_cell(
        CONTENT_W,
        20,
        "Round 2 understood Tamil, Hindi, English, and Malayalam. The latest build adds Telugu and Kannada. Every product has a name in each language. Mango is in the shop. Guava is not, and the assistant says so instead of inventing a shelf.",
    )
    pdf.set_font("Body", "B", 13)
    pdf.set_text_color(*GREEN)
    pdf.set_xy(LEFT, 390)
    pdf.multi_cell(CONTENT_W, 18, "Say maanga, aam, or mambazham. Tamil, Hindi, and Malayalam all mean mango.")

    # 7 — Look and owner
    pdf.new_slide(7, "A screen for the shopper and the owner")
    y = pdf.slide_title(["Round 2 was a demo. This looks like a shop."])
    gap = 18
    card_w = (CONTENT_W - gap) / 2
    pdf.card(
        LEFT,
        y + 8,
        card_w,
        210,
        "What the shopper sees",
        [
            "Warm green, like a grocery shop,",
            "not a settings page.",
            "A custom pointer. The route draws",
            "itself. The right aisle lights up.",
            "Motion stays quiet, and turns off",
            "when the phone asks for less motion.",
        ],
        bar=GREEN,
    )
    pdf.card(
        LEFT + card_w + gap,
        y + 8,
        card_w,
        210,
        "What the owner sees",
        [
            "Nothing until they sign in.",
            "Then prices, stock, and the shop UPI.",
            "Items sit in groups: fruit, dairy,",
            "snacks, and the rest.",
            "They can add a category the shop",
            "did not have, such as Bakery.",
        ],
        bar=GOLD,
    )

    # 8 — Close
    pdf.new_slide(8, "The promise is the same")
    y = pdf.slide_title(["Bigger store. Same honest answer."])
    y = pdf.paragraph(
        "Round 2 proved that voice can find a real shelf. The latest build is that idea at the size of a supermarket: more sections, a walk you can see, a longer list, and a page for the person who runs the shop.",
        y + 2,
        size=15,
        leading=22,
    )
    pdf.set_font("Body", "B", 14)
    pdf.set_text_color(*GREEN)
    pdf.set_xy(LEFT, y + 18)
    pdf.cell(CONTENT_W, 18, "Try this")
    pdf.set_font("Body", "", 14)
    pdf.set_text_color(*INK)
    pdf.set_xy(LEFT, y + 42)
    pdf.multi_cell(
        CONTENT_W,
        20,
        "Open it in Chrome. Allow the mic. Say “where is the mango”, then “left entrance”.\n"
        "Say “guava” and it will tell you the shop does not have it.",
    )
    pdf.set_font("Body", "", 12)
    pdf.set_text_color(*MUTED)
    pdf.set_xy(LEFT, y + 108)
    pdf.cell(CONTENT_W, 16, "Repo: github.com/Abishek-Suresh/voice-shopper")

    pdf.output(str(OUT))
    print(f"Wrote {OUT}  page={pdf.w:.0f}x{pdf.h:.0f}")


if __name__ == "__main__":
    build()
