"""Generate the final 10-slide ResQnect hackathon pitch deck (.pptx)."""
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

OUT_PATH = Path(__file__).resolve().parents[2] / "ResQnect_Final_Pitch_Deck.pptx"

# Palette: Clean dark executive theme with fiery orange & blue accents
BG_DARK = RGBColor(0x0D, 0x11, 0x17)
CARD_BG = RGBColor(0x16, 0x1B, 0x22)
CARD_ALT = RGBColor(0x1C, 0x22, 0x2B)
BORDER_SUBTLE = RGBColor(0x30, 0x36, 0x3D)
TEXT_WHITE = RGBColor(0xF0, 0xF6, 0xFC)
TEXT_MUTED = RGBColor(0x9E, 0xA7, 0xB3)
ACCENT_ORANGE = RGBColor(0xFA, 0x5D, 0x19)
ACCENT_BLUE = RGBColor(0x4E, 0x9A, 0xF1)
ACCENT_GREEN = RGBColor(0x42, 0xC3, 0x66)
ACCENT_RED = RGBColor(0xEB, 0x34, 0x24)
ACCENT_AMBER = RGBColor(0xEC, 0xB7, 0x30)

FONT_HEAD = "Segoe UI"
FONT_BODY = "Segoe UI"
FONT_MONO = "Consolas"


def set_bg(slide, color: RGBColor = BG_DARK) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    fill_color: RGBColor = CARD_BG,
    border_color: RGBColor | None = BORDER_SUBTLE,
    rounded: bool = True,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    if rounded and hasattr(shape, "adjustments") and len(shape.adjustments) > 0:
        shape.adjustments[0] = 0.04
    return shape


def add_text(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    text: str,
    size: int = 14,
    color: RGBColor = TEXT_WHITE,
    bold: bool = False,
    font: str = FONT_BODY,
    align=PP_ALIGN.LEFT,
):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = Pt(2)
    tf.margin_right = Pt(2)
    tf.margin_top = Pt(2)
    tf.margin_bottom = Pt(2)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    return box


def add_header(slide, eyebrow: str, title: str, subtitle: str = "") -> None:
    add_text(slide, 0.7, 0.38, 10.5, 0.3, eyebrow.upper(), size=11, color=ACCENT_ORANGE, bold=True, font=FONT_MONO)
    add_text(slide, 0.7, 0.65, 11.8, 0.55, title, size=28, color=TEXT_WHITE, bold=True, font=FONT_HEAD)
    if subtitle:
        add_text(slide, 0.7, 1.22, 11.8, 0.35, subtitle, size=12, color=TEXT_MUTED)


def add_footer(slide, slide_num: int) -> None:
    add_text(
        slide,
        0.7,
        7.05,
        8.5,
        0.3,
        "ResQnect — Intelligent Disaster Relief & Resource Allocation for Rural Villages",
        size=10,
        color=TEXT_MUTED,
    )
    add_text(
        slide,
        9.4,
        7.05,
        3.2,
        0.3,
        f"resqnect.vercel.app  |  {slide_num:02d} / 10",
        size=10,
        color=ACCENT_ORANGE,
        font=FONT_MONO,
        align=PP_ALIGN.RIGHT,
    )


def build_deck() -> None:
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # ── SLIDE 1: TITLE ──────────────────────────────────────────────────────
    s1 = prs.slides.add_slide(blank)
    set_bg(s1)
    add_text(
        s1,
        0.75,
        0.55,
        11.0,
        0.3,
        "DISASTER MANAGEMENT  ·  OR-TOOLS CP-SAT  ·  3D GEOSPATIAL  ·  ML BLACKOUT FORECAST",
        size=11,
        color=ACCENT_BLUE,
        bold=True,
        font=FONT_MONO,
    )
    add_text(
        s1,
        0.75,
        1.05,
        7.6,
        1.9,
        "ResQnect — Intelligent\nDisaster Relief for\nRural Villages",
        size=40,
        color=TEXT_WHITE,
        bold=True,
        font=FONT_HEAD,
    )

    add_rect(s1, 0.75, 3.35, 7.6, 2.55, CARD_BG, BORDER_SUBTLE)
    add_text(
        s1,
        1.05,
        3.55,
        7.0,
        0.8,
        "“Why should one village go hungry when another has more than enough?”",
        size=18,
        color=TEXT_WHITE,
        bold=True,
    )
    add_text(
        s1,
        1.05,
        4.35,
        7.0,
        1.0,
        "ResQnect connects NGOs, government authorities, and affected villages through one centralized platform that tracks supplies, prevents duplicate deliveries, predicts blackout demand via ML, and optimizes equitable relief.",
        size=13,
        color=TEXT_MUTED,
    )
    add_text(
        s1,
        1.05,
        5.42,
        7.0,
        0.35,
        "Right Resources. Right Place. Right Time.   |   Live: https://resqnect.vercel.app",
        size=12,
        color=ACCENT_ORANGE,
        bold=True,
    )

    # Team Card
    add_rect(s1, 8.75, 1.15, 3.85, 4.75, CARD_BG, BORDER_SUBTLE)
    add_text(s1, 9.05, 1.4, 3.2, 0.3, "Presented By Team", size=12, color=TEXT_MUTED)
    add_text(s1, 9.05, 1.7, 3.2, 0.45, "Cursorites", size=24, color=ACCENT_BLUE, bold=True)
    members = [
        ("01", "Rijul Bhattacharjee"),
        ("02", "Shrijan Kumar Ojha"),
        ("03", "Krishna Agrawal"),
        ("04", "Swayansh Siddh Supkar"),
    ]
    for idx, (num, name) in enumerate(members):
        y = 2.4 + idx * 0.78
        add_rect(s1, 9.05, y, 3.25, 0.62, CARD_ALT, BORDER_SUBTLE)
        add_text(s1, 9.22, y + 0.14, 0.5, 0.35, f"{num}.", size=13, color=ACCENT_ORANGE, bold=True, font=FONT_MONO)
        add_text(s1, 9.68, y + 0.14, 2.5, 0.35, name, size=13, color=TEXT_WHITE, bold=True)
    add_footer(s1, 1)

    # ── SLIDE 2: PROBLEM STATEMENT ──────────────────────────────────────────
    s2 = prs.slides.add_slide(blank)
    set_bg(s2)
    add_header(
        s2,
        "Problem Statement · Slide 02 / 10",
        "The Hidden Crisis in Disaster Relief",
        "Field bottlenecks and incomplete humanitarian coordination (UN OCHA, 2026)",
    )
    problems = [
        ("01. Fragmented NGO Operations", "Multiple NGOs and government agencies operate independently without a unified resource-sharing platform."),
        ("02. Unequal Resource Distribution", "Accessible villages receive excess food and water while cut-off communities face critical shortages."),
        ("03. Duplicate Relief Efforts", "Multiple organizations unknowingly dispatch supplies to the exact same villages simultaneously."),
        ("04. Lack of Real-Time Visibility", "Relief teams cannot track what has already been delivered, what is in transit, or what is still needed."),
        ("05. Resource Wastage", "Excess supplies remain unused or expire in one cluster while neighboring villages remain underserved."),
        ("06. Communication Blackouts", "When floods knock out cell towers, village reps cannot send SOS updates — delaying shortage detection."),
    ]
    for idx, (heading, desc) in enumerate(problems):
        col = idx % 2
        row = idx // 2
        x = 0.7 + col * 6.05
        y = 1.78 + row * 1.45
        add_rect(s2, x, y, 5.8, 1.3, CARD_BG, BORDER_SUBTLE)
        add_text(s2, x + 0.22, y + 0.16, 5.35, 0.32, heading, size=14, color=ACCENT_BLUE, bold=True)
        add_text(s2, x + 0.22, y + 0.5, 5.35, 0.7, desc, size=12, color=TEXT_MUTED)

    add_rect(s2, 0.7, 6.22, 11.9, 0.62, RGBColor(0x2B, 0x18, 0x10), ACCENT_ORANGE)
    add_text(
        s2,
        0.95,
        6.35,
        11.4,
        0.35,
        "Core Principle: The availability of resources does not guarantee their equitable distribution.",
        size=14,
        color=TEXT_WHITE,
        bold=True,
    )
    add_footer(s2, 2)

    # ── SLIDE 3: FIELD SCENARIO ─────────────────────────────────────────────
    s3 = prs.slides.add_slide(blank)
    set_bg(s3)
    add_header(
        s3,
        "Field Scenario · Slide 03 / 10",
        "Five Disaster-Affected Villages — One Distribution Failure",
        "Total supply equals total demand (2,000 packets), yet 3 of 5 villages remain critically underserved.",
    )
    add_rect(s3, 0.7, 1.8, 7.35, 4.1, CARD_BG, BORDER_SUBTLE)
    headers = ["Village", "Required", "Received", "Balance / Status"]
    col_x = [0.95, 2.9, 4.5, 6.0]
    for cx, h in zip(col_x, headers):
        add_text(s3, cx, 1.98, 1.8, 0.35, h, size=12, color=ACCENT_BLUE, bold=True)

    rows = [
        ("Village A", "500", "1,000", "+500 excess", ACCENT_GREEN),
        ("Village B", "400", "800", "+400 excess", ACCENT_GREEN),
        ("Village C", "600", "200", "-400 shortage", ACCENT_RED),
        ("Village D", "300", "0", "-300 shortage", ACCENT_RED),
        ("Village E", "200", "0", "-200 shortage", ACCENT_RED),
        ("Total", "2,000", "2,000", "55% Fulfilled (Unequal)", ACCENT_AMBER),
    ]
    for r_idx, (v, req, rec, st, st_col) in enumerate(rows):
        ry = 2.48 + r_idx * 0.54
        if r_idx == len(rows) - 1:
            add_rect(s3, 0.85, ry - 0.04, 7.05, 0.46, CARD_ALT, None, rounded=False)
        add_text(s3, 0.95, ry, 1.8, 0.35, v, size=13, color=TEXT_WHITE, bold=(r_idx == 5))
        add_text(s3, 2.9, ry, 1.2, 0.35, req, size=13, color=TEXT_MUTED, font=FONT_MONO)
        add_text(s3, 4.5, ry, 1.2, 0.35, rec, size=13, color=TEXT_WHITE, font=FONT_MONO)
        add_text(s3, 6.0, ry, 1.9, 0.35, st, size=12, color=st_col, bold=True, font=FONT_MONO)

    # Right summary card
    add_rect(s3, 8.35, 1.8, 4.25, 1.9, CARD_BG, ACCENT_GREEN)
    add_text(s3, 8.65, 2.0, 3.6, 0.35, "55% Demand Fulfilled", size=22, color=ACCENT_GREEN, bold=True)
    add_text(s3, 8.65, 2.45, 3.6, 1.0, "1,100 packets reached needed targets, while 900 packets were over-delivered to Village A & B.", size=12, color=TEXT_MUTED)

    add_rect(s3, 8.35, 3.95, 4.25, 1.95, CARD_BG, ACCENT_RED)
    add_text(s3, 8.65, 4.15, 3.6, 0.35, "45% Critical Shortfall", size=22, color=ACCENT_RED, bold=True)
    add_text(s3, 8.65, 4.6, 3.6, 1.0, "Villages D & E received 0 packets despite enough regional inventory existing nearby.", size=12, color=TEXT_MUTED)

    add_rect(s3, 0.7, 6.18, 11.9, 0.64, RGBColor(0x2A, 0x13, 0x16), ACCENT_RED)
    add_text(
        s3,
        0.95,
        6.32,
        11.4,
        0.35,
        "ResQnect Insight: ResQnect turns this 55% unequal state into near-100% equitable fulfillment via Surplus Redistribution + CP-SAT.",
        size=13,
        color=TEXT_WHITE,
        bold=True,
    )
    add_footer(s3, 3)

    # ── SLIDE 4: FEATURES & PROPOSED SOLUTION ───────────────────────────────
    s4 = prs.slides.add_slide(blank)
    set_bg(s4)
    add_header(
        s4,
        "Features & Solution · Slide 04 / 10",
        "List of Features with Proposed Solution",
        "How each ResQnect capability directly resolves a field failure",
    )
    features = [
        ("01. Centralized Coordination", "Fragmented NGO operations", "Connects Government, NGOs, and Village Reps in one real-time Supabase workspace."),
        ("02. Atomic Duplicate Prevention", "Repeated relief deliveries", "PostgreSQL RPC locks inventory at reservation so two NGOs never double-book a village."),
        ("03. Two-Stage CP-SAT Equity", "Unequal distribution", "Google OR-Tools maximizes the worst-off village coverage floor before minimizing distance."),
        ("04. Surplus Redistribution", "Excess supplies & wastage", "Identifies verified village surpluses and proposes village-to-village transfers first."),
        ("05. Blackout ML Predictor", "No internet / cell outage", "Trains on ASDMA 2022 + Open-Meteo rainfall to forecast needs (UNVERIFIED ML ESTIMATE)."),
        ("06. 3D Geospatial & Globe UI", "Poor spatial awareness", "Interactive Leaflet + OpenStreetMap 3D view with place names + Three.js 3D relief globe."),
    ]
    for idx, (feat, chal, sol) in enumerate(features):
        y = 1.75 + idx * 0.84
        add_rect(s4, 0.7, y, 11.9, 0.74, CARD_BG, BORDER_SUBTLE)
        add_text(s4, 0.9, y + 0.2, 3.1, 0.35, feat, size=13, color=ACCENT_BLUE, bold=True)
        add_text(s4, 4.1, y + 0.2, 2.7, 0.35, chal, size=12, color=ACCENT_AMBER)
        add_text(s4, 6.9, y + 0.16, 5.5, 0.45, sol, size=12, color=TEXT_WHITE)
    add_footer(s4, 4)

    # ── SLIDE 5: END-TO-END PROCESS FLOW ────────────────────────────────────
    s5 = prs.slides.add_slide(blank)
    set_bg(s5)
    add_header(
        s5,
        "Process & Architecture · Slide 05 / 10",
        "End-to-End Decision Pipeline",
        "From disaster onset and blackout prediction to verified last-mile delivery",
    )
    steps = [
        ("01. Disaster & Weather", "Open-Meteo + USGS feeds detect flood/hazard escalation.", ACCENT_BLUE),
        ("02. SOS or ML Forecast", "Village Rep updates needs OR ML predicts blackout demand.", ACCENT_ORANGE),
        ("03. NGO Stock Sync", "NGOs publish live food, water, medical, and shelter stock.", ACCENT_BLUE),
        ("04. Surplus & Priority", "Views compute uncommitted shortfalls & village surpluses.", ACCENT_AMBER),
        ("05. CP-SAT Allocation", "Two-stage OR-Tools solver builds fair, accessible plans.", ACCENT_ORANGE),
        ("06. Atomic Reservation", "PostgreSQL RPC locks stock and blocks duplicate dispatches.", ACCENT_GREEN),
        ("07. 3D Map & Routing", "3D Leaflet + OpenStreetMap & ORS visualize delivery routes.", ACCENT_BLUE),
        ("08. Rep Verification", "Village Rep confirms receipt; dashboard updates in real time.", ACCENT_GREEN),
    ]
    for idx, (st_title, st_desc, col) in enumerate(steps):
        c = idx % 4
        r = idx // 4
        x = 0.7 + c * 3.02
        y = 1.95 + r * 2.35
        add_rect(s5, x, y, 2.82, 2.0, CARD_BG, col)
        add_text(s5, x + 0.18, y + 0.22, 2.46, 0.35, st_title, size=13, color=col, bold=True)
        add_text(s5, x + 0.18, y + 0.68, 2.46, 1.1, st_desc, size=12, color=TEXT_MUTED)
    add_footer(s5, 5)

    # ── SLIDE 6: IMPACT ─────────────────────────────────────────────────────
    s6 = prs.slides.add_slide(blank)
    set_bg(s6)
    add_header(
        s6,
        "Impact · Slide 06 / 10",
        "Measurable Humanitarian Impact",
        "Transforming fragmented flood relief into coordinated, equitable response",
    )
    add_rect(s6, 0.7, 1.85, 5.7, 3.1, CARD_BG, ACCENT_RED)
    add_text(s6, 1.0, 2.08, 5.1, 0.4, "Before ResQnect", size=20, color=ACCENT_RED, bold=True)
    before_pts = [
        "• Delayed delivery to cut-off rural clusters",
        "• Duplicate NGO shipments to accessible hubs",
        "• Blind spots during telecom / cell tower blackouts",
        "• Zero visibility into neighboring village surpluses",
    ]
    add_text(s6, 1.0, 2.65, 5.1, 2.0, "\n".join(before_pts), size=14, color=TEXT_MUTED)

    add_rect(s6, 6.9, 1.85, 5.7, 3.1, CARD_BG, ACCENT_GREEN)
    add_text(s6, 7.2, 2.08, 5.1, 0.4, "After ResQnect", size=20, color=ACCENT_GREEN, bold=True)
    after_pts = [
        "• Fairness-first mathematical allocation in <50 ms",
        "• Atomic RPC locks prevent over-commitment",
        "• ML Blackout Forecast bridges cell outages safely",
        "• Real-time 3D Leaflet + OSM operational awareness",
    ]
    add_text(s6, 7.2, 2.65, 5.1, 2.0, "\n".join(after_pts), size=14, color=TEXT_WHITE)

    kpis = [
        ("55% -> ~100%", "Fairness Coverage"),
        ("0", "Duplicate Dispatches"),
        ("35 Districts", "Assam ML Training"),
        ("< 50 ms", "CP-SAT Solve Time"),
    ]
    for idx, (val, lbl) in enumerate(kpis):
        kx = 0.7 + idx * 3.02
        add_rect(s6, kx, 5.25, 2.82, 1.45, CARD_ALT, BORDER_SUBTLE)
        add_text(s6, kx + 0.18, 5.45, 2.46, 0.45, val, size=22, color=ACCENT_ORANGE, bold=True, font=FONT_MONO)
        add_text(s6, kx + 0.18, 6.02, 2.46, 0.4, lbl, size=12, color=TEXT_MUTED)
    add_footer(s6, 6)

    # ── SLIDE 7: TECH STACK ─────────────────────────────────────────────────
    s7 = prs.slides.add_slide(blank)
    set_bg(s7)
    add_header(
        s7,
        "Technologies Used · Slide 07 / 10",
        "Production Tech Stack — Built & Deployed",
        "Lightweight, deterministic, and cloud-ready — no GPU required",
    )
    cols = [
        (
            "Frontend & 3D Visualization",
            ACCENT_ORANGE,
            [
                ("React 19 + TypeScript + Vite", "Firecrawl-inspired command console"),
                ("Three.js WebGL Globe", "Interactive 3D relief network arcs"),
                ("Leaflet.js + OpenStreetMap", "3D tilted geospatial map & place names"),
                ("Tailwind CSS v4 + Recharts", "Scroll animations & fulfillment charts"),
            ],
        ),
        (
            "Backend, Optimization & ML",
            ACCENT_BLUE,
            [
                ("Python + FastAPI + Pydantic", "Async REST API & role-gated routes"),
                ("Google OR-Tools (CP-SAT)", "Two-stage fairness & redistribution"),
                ("scikit-learn + joblib", "Blackout flood impact ML predictor"),
                ("Open-Meteo + USGS + ORS", "Live weather, hazard & road routing"),
            ],
        ),
        (
            "Data, Security & Hosting",
            ACCENT_GREEN,
            [
                ("Supabase PostgreSQL + RPC", "Atomic reservation & audit ledger"),
                ("Supabase Auth + RLS", "JWT & role-based access control"),
                ("Supabase Realtime", "Live multi-control-room sync"),
                ("Vercel + Render", "Live at resqnect.vercel.app"),
            ],
        ),
    ]
    for idx, (col_title, col_accent, items) in enumerate(cols):
        cx = 0.7 + idx * 4.05
        add_rect(s7, cx, 1.8, 3.8, 4.95, CARD_BG, BORDER_SUBTLE)
        add_text(s7, cx + 0.2, 1.98, 3.4, 0.35, col_title, size=15, color=col_accent, bold=True)
        for j, (name, desc) in enumerate(items):
            iy = 2.48 + j * 1.04
            add_rect(s7, cx + 0.2, iy, 3.4, 0.9, CARD_ALT, BORDER_SUBTLE)
            add_text(s7, cx + 0.34, iy + 0.12, 3.1, 0.3, name, size=12, color=TEXT_WHITE, bold=True)
            add_text(s7, cx + 0.34, iy + 0.44, 3.1, 0.35, desc, size=11, color=TEXT_MUTED)
    add_footer(s7, 7)

    # ── SLIDE 8: FUTURE SCOPE ───────────────────────────────────────────────
    s8 = prs.slides.add_slide(blank)
    set_bg(s8)
    add_header(
        s8,
        "Future Scope · Slide 08 / 10",
        "Roadmap & Field Resilience Expansion",
        "Scaling ResQnect for NDMA/SDMA integration and zero-connectivity environments",
    )
    roadmap = [
        ("01. NDMA / SDMA Integration", "Direct API hooks into state disaster management authorities & relief warehouses."),
        ("02. SMS & LoRaWAN Mesh Gateway", "Allow offline village reps to send compressed SOS packets over SMS/mesh relays."),
        ("03. Live Flood-Aware Road Rerouting", "Combine Copernicus/Bhuvan flood polygons with A* / Dijkstra road-closure routing."),
        ("04. Silent Zone Auto-Alerting", "Automatically escalate villages whose telemetry heartbeats go dark during storms."),
        ("05. Multilingual Regional UI", "Assamese, Hindi, Bengali, and regional voice/SMS prompts for local responders."),
        ("06. Multi-Hazard Support", "Extend ML training beyond floods to cyclones, landslides, and earthquakes."),
    ]
    for idx, (rt, rd) in enumerate(roadmap):
        col = idx % 2
        row = idx // 2
        x = 0.7 + col * 6.05
        y = 1.82 + row * 1.62
        add_rect(s8, x, y, 5.8, 1.4, CARD_BG, BORDER_SUBTLE)
        add_text(s8, x + 0.22, y + 0.18, 5.35, 0.35, rt, size=14, color=ACCENT_ORANGE, bold=True)
        add_text(s8, x + 0.22, y + 0.58, 5.35, 0.7, rd, size=12, color=TEXT_MUTED)
    add_footer(s8, 8)

    # ── SLIDE 9: REFERENCES & OPEN DATA ─────────────────────────────────────
    s9 = prs.slides.add_slide(blank)
    set_bg(s9)
    add_header(
        s9,
        "References · Slide 09 / 10",
        "References & Open Data Sources",
        "Verified humanitarian datasets, weather APIs, geospatial layers, and solvers",
    )
    refs = [
        ("[1] CivicDataLab IDEA-FRM (ASDMA 2022)", "Assam Flood Impact & Relief Dataset (CC-BY 4.0) used for ML training"),
        ("[2] United Nations OCHA (2026)", "State of Open Humanitarian Data — https://data.humdata.org"),
        ("[3] Open-Meteo Weather & Archive API", "Historical 2022 & live 7-day rainfall feeds — https://open-meteo.com"),
        ("[4] OpenStreetMap & Leaflet.js", "Open road topology, place labels & 3D map tiles — https://openstreetmap.org"),
        ("[5] USGS Earthquake & Hazard Feeds", "Real-time seismic/disaster event ingestion — https://earthquake.usgs.gov"),
        ("[6] Google OR-Tools & OpenRouteService", "CP-SAT combinatorial solver & road routing — https://developers.google.com/optimization"),
    ]
    for idx, (r_title, r_desc) in enumerate(refs):
        col = idx % 2
        row = idx // 2
        x = 0.7 + col * 6.05
        y = 1.82 + row * 1.62
        add_rect(s9, x, y, 5.8, 1.4, CARD_BG, BORDER_SUBTLE)
        add_text(s9, x + 0.22, y + 0.18, 5.35, 0.35, r_title, size=13, color=ACCENT_BLUE, bold=True)
        add_text(s9, x + 0.22, y + 0.6, 5.35, 0.65, r_desc, size=12, color=TEXT_MUTED)
    add_footer(s9, 9)

    # ── SLIDE 10: THANK YOU ─────────────────────────────────────────────────
    s10 = prs.slides.add_slide(blank)
    set_bg(s10)
    add_text(s10, 0.75, 0.5, 5.0, 0.3, "CLOSING · SLIDE 10 / 10", size=11, color=ACCENT_ORANGE, bold=True, font=FONT_MONO)
    add_text(s10, 0.75, 1.45, 11.8, 0.9, "Thank You", size=48, color=TEXT_WHITE, bold=True, align=PP_ALIGN.CENTER)
    add_text(
        s10,
        0.75,
        2.35,
        11.8,
        0.45,
        "ResQnect — Intelligent Disaster Relief & Resource Allocation for Rural Villages",
        size=16,
        color=TEXT_MUTED,
        align=PP_ALIGN.CENTER,
    )
    add_rect(s10, 1.65, 3.15, 10.0, 2.75, CARD_BG, ACCENT_ORANGE)
    add_text(
        s10,
        2.0,
        3.45,
        9.3,
        0.9,
        "“During a disaster, no village should go hungry simply because another village received more than it needed.”",
        size=18,
        color=TEXT_WHITE,
        bold=True,
        align=PP_ALIGN.CENTER,
    )
    add_text(
        s10,
        2.0,
        4.45,
        9.3,
        0.7,
        "One Platform. Connected Organizations. Equitable Relief.\nRight Resources. Right Place. Right Time.",
        size=14,
        color=ACCENT_BLUE,
        bold=True,
        align=PP_ALIGN.CENTER,
    )
    add_text(
        s10,
        2.0,
        5.3,
        9.3,
        0.4,
        "Live Demo: https://resqnect.vercel.app   |   GitHub: github.com/rjb2k61/ResQnect",
        size=12,
        color=ACCENT_ORANGE,
        bold=True,
        font=FONT_MONO,
        align=PP_ALIGN.CENTER,
    )
    add_footer(s10, 10)

    prs.save(OUT_PATH)
    print(f"Saved {OUT_PATH} ({OUT_PATH.stat().st_size} bytes, {len(prs.slides)} slides)")


if __name__ == "__main__":
    build_deck()
