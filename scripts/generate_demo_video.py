"""
Bitig 15-Second High-Impact Marketing Demo Video & GIF Generator (Ultra Edition)
Features:
- Pure dark studio background with subtle deep grid + Gaussian-blurred ambient glow
- Full dynamic terminal background with realistic shell logs, git history, and dev server
- High-precision vector typography and iconography (zero missing glyphs)
- Keystroke visualizer & interactive pulse animations
- 1080p Master MP4, 720p Web MP4, 1080x1080 Square MP4, and optimized GIF.
"""

import math
import os
import sys
import subprocess

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WIDTH = 1920
HEIGHT = 1080
FPS = 30
TOTAL_FRAMES = 450  # 15.0 seconds exactly

# Load fonts
FONT_CODE_PATH = "C:/Windows/Fonts/CascadiaCode.ttf"
FONT_UI_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_UI_REG = "C:/Windows/Fonts/segoeui.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except:
        return ImageFont.load_default()

font_title_huge = get_font(FONT_UI_BOLD, 78)
font_title = get_font(FONT_UI_BOLD, 46)
font_subtitle = get_font(FONT_UI_REG, 25)
font_feature_badge = get_font(FONT_UI_BOLD, 21)
font_banner = get_font(FONT_UI_BOLD, 26)

font_term_code = get_font(FONT_CODE_PATH, 24)
font_term_code_bold = get_font(FONT_CODE_PATH, 24)
font_term_code_small = get_font(FONT_CODE_PATH, 20)
font_term_code_tiny = get_font(FONT_CODE_PATH, 16)

font_ui_bold = get_font(FONT_UI_BOLD, 20)
font_ui_med = get_font(FONT_UI_REG, 20)
font_ui_small = get_font(FONT_UI_REG, 16)
font_ui_small_bold = get_font(FONT_UI_BOLD, 16)
font_key_badge = get_font(FONT_CODE_PATH, 20)

# Pre-generate High-End Gaussian Blurred Studio Background
def create_studio_background():
    base = Image.new("RGBA", (WIDTH, HEIGHT), (9, 11, 16, 255))
    
    # Subtle dark grid on the base layer
    bdraw = ImageDraw.Draw(base)
    grid_size = 64
    for x in range(0, WIDTH, grid_size):
        bdraw.line([(x, 0), (x, HEIGHT)], fill=(16, 20, 30, 255), width=1)
    for y in range(0, HEIGHT, grid_size):
        bdraw.line([(0, y), (WIDTH, y)], fill=(16, 20, 30, 255), width=1)
        
    glow_layer = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    
    # Left cyan ambient spotlight
    gdraw.ellipse([80, 40, 780, 740], fill=(14, 165, 233, 50))
    # Right purple ambient spotlight
    gdraw.ellipse([1180, 340, 1880, 1040], fill=(168, 85, 247, 45))
    # Center subtle indigo glow
    gdraw.ellipse([680, 280, 1240, 840], fill=(99, 102, 241, 25))
    
    blurred = glow_layer.filter(ImageFilter.GaussianBlur(130))
    bg = Image.alpha_composite(base, blurred)
    return bg

STUDIO_BG = create_studio_background()

# Easing Functions
def ease_out_back(x):
    c1 = 1.70158
    c3 = c1 + 1
    return 1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2)

# Vector Icon Drawing Helpers (100% Crisp, No Missing Glyph Boxes)
def draw_lightning(d, cx, cy, s, col):
    pts = [
        (cx + s*0.12, cy - s*0.5),
        (cx - s*0.38, cy + s*0.05),
        (cx - s*0.05, cy + s*0.05),
        (cx - s*0.18, cy + s*0.5),
        (cx + s*0.38, cy - s*0.05),
        (cx + s*0.05, cy - s*0.05)
    ]
    d.polygon(pts, fill=col)

def draw_lock(d, cx, cy, s, col):
    d.arc([cx - s*0.24, cy - s*0.44, cx + s*0.24, cy - s*0.04], start=180, end=0, fill=col, width=int(max(2, s*0.1)))
    d.rounded_rectangle([cx - s*0.34, cy - s*0.08, cx + s*0.34, cy + s*0.38], radius=int(s*0.08), fill=col)

def draw_star(d, cx, cy, s, col):
    pts = []
    for i in range(10):
        r = s*0.5 if i % 2 == 0 else s*0.22
        ang = i * math.pi / 5 - math.pi / 2
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    d.polygon(pts, fill=col)

def draw_sparkle(d, cx, cy, s, col):
    d.polygon([
        (cx, cy - s*0.5), (cx + s*0.14, cy - s*0.14),
        (cx + s*0.5, cy), (cx + s*0.14, cy + s*0.14),
        (cx, cy + s*0.5), (cx - s*0.14, cy + s*0.14),
        (cx - s*0.5, cy), (cx - s*0.14, cy - s*0.14)
    ], fill=col)

def draw_check(d, cx, cy, s, col):
    d.line([(cx - s*0.35, cy), (cx - s*0.1, cy + s*0.28), (cx + s*0.38, cy - s*0.32)], fill=col, width=int(max(2, s*0.14)))

def draw_arrow_prompt(d, cx, cy, s, col):
    d.polygon([(cx - s*0.25, cy - s*0.35), (cx + s*0.25, cy), (cx - s*0.25, cy + s*0.35)], fill=col)

# UI Components
def draw_rounded_rect_with_shadow(draw, bbox, radius, fill, border_color=None, border_width=1, shadow_blur=16, shadow_color=(0, 0, 0, 140)):
    if shadow_blur > 0:
        sx0, sy0, sx1, sy1 = bbox
        for i in range(shadow_blur, 0, -4):
            alpha = int(shadow_color[3] * (1.0 - i / shadow_blur) * 0.4)
            draw.rounded_rectangle(
                [sx0 - i, sy0 + 6 - i//2, sx1 + i, sy1 + 10 + i],
                radius=radius + i,
                fill=(0, 0, 0, alpha)
            )
    draw.rounded_rectangle(bbox, radius=radius, fill=fill, outline=border_color, width=border_width)

def draw_top_feature_banner(draw, title, subtitle="", icon_type="lightning"):
    pill_w = 880
    pill_h = 58
    x0 = (WIDTH - pill_w) // 2
    y0 = 34
    x1 = x0 + pill_w
    y1 = y0 + pill_h
    
    # Outer glow
    draw.rounded_rectangle([x0 - 3, y0 - 3, x1 + 3, y1 + 3], radius=29, fill=(56, 189, 248, 22))
    draw.rounded_rectangle([x0, y0, x1, y1], radius=29, fill=(16, 20, 30, 245), outline=(56, 189, 248, 180), width=2)
    
    icon_x = x0 + 44
    icon_y = y0 + pill_h // 2
    
    if icon_type == "lightning":
        draw_lightning(draw, icon_x, icon_y, 24, (56, 189, 248, 255))
    elif icon_type == "lock":
        draw_lock(draw, icon_x, icon_y, 24, (245, 158, 11, 255))
    elif icon_type == "ai":
        draw_sparkle(draw, icon_x, icon_y, 24, (210, 168, 255, 255))
    elif icon_type == "panes":
        draw_sparkle(draw, icon_x, icon_y, 24, (56, 189, 248, 255))
        
    draw.text((x0 + 76, icon_y), title, fill=(240, 246, 252, 255), font=font_banner, anchor="lm")

def draw_terminal_frame(draw, bbox, title="Bitig", active_tab="bitig", tabs=None, opacity=255):
    x0, y0, x1, y1 = bbox
    radius = 16
    
    # Main Terminal Window Body with drop shadow
    draw_rounded_rect_with_shadow(draw, bbox, radius=radius, fill=(12, 15, 22, opacity), border_color=(38, 44, 58, opacity), border_width=2, shadow_blur=24)
    
    # Titlebar / Tabbar
    tb_h = 44
    draw.rounded_rectangle([x0, y0, x1, y0 + tb_h], radius=radius, fill=(18, 21, 30, opacity))
    draw.rectangle([x0, y0 + radius, x1, y0 + tb_h], fill=(18, 21, 30, opacity))
    draw.line([(x0, y0 + tb_h), (x1, y0 + tb_h)], fill=(30, 35, 46, opacity), width=1)
    
    # Windows Controls (Minimize, Maximize, Close)
    cx = x1 - 36
    cy = y0 + 22
    draw.line([(cx - 5, cy - 5), (cx + 5, cy + 5)], fill=(139, 147, 167, opacity), width=1)
    draw.line([(cx + 5, cy - 5), (cx - 5, cy + 5)], fill=(139, 147, 167, opacity), width=1)
    mx = cx - 28
    draw.rectangle([(mx - 5, cy - 5), (mx + 5, cy + 5)], outline=(139, 147, 167, opacity), width=1)
    minx = mx - 28
    draw.line([(minx - 5, cy), (minx + 5, cy)], fill=(139, 147, 167, opacity), width=1)
    
    # Tabs
    if tabs is None:
        tabs = [("bitig", True), ("api", False), ("wsl: ubuntu", False)]
        
    cur_x = x0 + 16
    for tab_text, is_active in tabs:
        tw = int(draw.textlength(tab_text, font=font_ui_small_bold)) + 58
        th = 30
        ty = y0 + 7
        if is_active:
            draw.rounded_rectangle([cur_x, ty, cur_x + tw, ty + th], radius=8, fill=(12, 15, 22, opacity), outline=(56, 189, 248, int(opacity*0.6)), width=1)
            draw.rounded_rectangle([cur_x + 10, ty + 2, cur_x + tw - 10, ty + 4], radius=2, fill=(56, 189, 248, opacity))
            draw_arrow_prompt(draw, cur_x + 16, ty + 15, 12, (56, 189, 248, opacity))
            draw.text((cur_x + 28, ty + 15), tab_text, fill=(240, 246, 252, opacity), font=font_ui_small_bold, anchor="lm")
            draw.text((cur_x + tw - 12, ty + 14), "x", fill=(139, 147, 167, opacity), font=font_ui_small, anchor="mm")
        else:
            draw.rounded_rectangle([cur_x, ty, cur_x + tw, ty + th], radius=8, fill=(20, 24, 34, int(opacity*0.6)))
            draw_arrow_prompt(draw, cur_x + 16, ty + 15, 10, (100, 116, 139, opacity))
            draw.text((cur_x + 28, ty + 15), tab_text, fill=(139, 147, 167, int(opacity*0.8)), font=font_ui_small, anchor="lm")
            draw.text((cur_x + tw - 12, ty + 14), "x", fill=(75, 82, 99, opacity), font=font_ui_small, anchor="mm")
        cur_x += tw + 8
        
    draw.text((cur_x + 8, y0 + 22), "+", fill=(139, 147, 167, opacity), font=font_ui_bold, anchor="mm")
    
    # Status bar at bottom
    sb_h = 32
    sby0 = y1 - sb_h
    draw.rounded_rectangle([x0, sby0, x1, y1], radius=radius, fill=(18, 21, 30, opacity))
    draw.rectangle([x0, sby0, x1, y1 - radius], fill=(18, 21, 30, opacity))
    draw.line([(x0, sby0), (x1, sby0)], fill=(30, 35, 46, opacity), width=1)
    
    draw.text((x0 + 20, sby0 + 16), "PowerShell 7.4.2", fill=(139, 147, 167, opacity), font=font_ui_small, anchor="lm")
    draw.text((x0 + 180, sby0 + 16), "UTF-8", fill=(100, 110, 130, opacity), font=font_ui_small, anchor="lm")
    
    draw_lightning(draw, x0 + 260, sby0 + 16, 14, (56, 189, 248, opacity))
    draw.text((x0 + 274, sby0 + 16), "ConPTY Native", fill=(56, 189, 248, opacity), font=font_ui_small_bold, anchor="lm")
    
    draw_lock(draw, x1 - 220, sby0 + 16, 14, (126, 231, 135, opacity))
    draw.text((x1 - 200, sby0 + 16), "100% Local · No Telemetry", fill=(126, 231, 135, opacity), font=font_ui_small_bold, anchor="lm")

def draw_key_pill(draw, center_x, center_y, key_text, desc=""):
    key_w = int(draw.textlength(key_text, font=font_key_badge)) + 28
    desc_w = int(draw.textlength(desc, font=font_ui_bold)) + 20 if desc else 0
    total_w = key_w + desc_w + (16 if desc else 0)
    kh = 44
    x0 = center_x - total_w // 2
    y0 = center_y - kh // 2
    x1 = x0 + total_w
    y1 = y0 + kh
    
    # Outer glow
    draw.rounded_rectangle([x0 - 4, y0 - 4, x1 + 4, y1 + 4], radius=14, fill=(168, 85, 247, 35))
    draw.rounded_rectangle([x0, y0, x1, y1], radius=12, fill=(26, 18, 40, 245), outline=(192, 132, 252, 220), width=2)
    
    # Keycap badge
    draw.rounded_rectangle([x0 + 6, y0 + 6, x0 + 6 + key_w, y1 - 6], radius=8, fill=(46, 28, 74, 255), outline=(210, 168, 255, 180), width=1)
    draw.text((x0 + 6 + key_w//2, center_y), key_text, fill=(240, 171, 252, 255), font=font_key_badge, anchor="mm")
    
    if desc:
        draw.text((x0 + key_w + 18, center_y), desc, fill=(255, 255, 255, 255), font=font_ui_bold, anchor="lm")

# Render Master Single Frame
def render_frame(f):
    img = STUDIO_BG.copy()
    draw = ImageDraw.Draw(img, "RGBA")
    
    # =========================================================================
    # SCENE 1: THE HERO HOOK (Frames 0 - 75 / 0.0s - 2.5s)
    # =========================================================================
    if f < 75:
        e_in = ease_out_back(min(1.0, f / 35.0))
        title_y = int(116 + (1.0 - e_in) * -60)
        title_alpha = int(min(255, f * 14))
        
        # Big Brand Title
        draw.text((WIDTH // 2, title_y), "B I T I G", fill=(56, 189, 248, title_alpha), font=font_title_huge, anchor="mm")
        draw.text((WIDTH // 2, title_y + 68), "The Intelligent Windows Terminal You Deserve", fill=(240, 246, 252, title_alpha), font=font_subtitle, anchor="mm")
        
        # 3 Value Badges
        badge_y = title_y + 130
        badges = [
            ("100% Local & Fast", (56, 189, 248), "lightning"),
            ("Zero Cloud / Zero Telemetry", (126, 231, 135), "lock"),
            ("Ghost Autocomplete & AI", (210, 168, 255), "ai")
        ]
        
        badge_xs = [WIDTH//2 - 420, WIDTH//2, WIDTH//2 + 420]
        for idx, (b_text, b_col, b_icon) in enumerate(badges):
            b_alpha = int(min(255, max(0, (f - 8 - idx*6) * 16)))
            bx = badge_xs[idx]
            bw = 360
            draw.rounded_rectangle([bx - bw//2, badge_y - 24, bx + bw//2, badge_y + 24], radius=14, fill=(18, 22, 32, b_alpha), outline=(*b_col, int(b_alpha*0.7)), width=2)
            
            icon_x = bx - bw//2 + 30
            if b_icon == "lightning":
                draw_lightning(draw, icon_x, badge_y, 20, (*b_col, b_alpha))
            elif b_icon == "lock":
                draw_lock(draw, icon_x, badge_y, 20, (*b_col, b_alpha))
            elif b_icon == "ai":
                draw_sparkle(draw, icon_x, badge_y, 20, (*b_col, b_alpha))
                
            draw.text((bx + 10, badge_y), b_text, fill=(*b_col, b_alpha), font=font_feature_badge, anchor="mm")
            
        # Floating Terminal Window preview entering from bottom
        term_y_offset = int((1.0 - e_in) * 400)
        term_box = [180, 410 + term_y_offset, WIDTH - 180, 1020 + term_y_offset]
        draw_terminal_frame(draw, term_box, opacity=title_alpha)
        
        tx0 = term_box[0] + 36
        ty0 = term_box[1] + 70
        draw.text((tx0, ty0), "PS C:\\dev\\bitig>", fill=(125, 211, 252, title_alpha), font=font_term_code)
        draw.text((tx0 + 260, ty0), "npm run dev", fill=(240, 246, 252, title_alpha), font=font_term_code)
        
        draw.text((tx0, ty0 + 44), "  vite v7  building for development...", fill=(100, 116, 139, title_alpha), font=font_term_code)
        draw_check(draw, tx0 + 16, ty0 + 90, 18, (126, 231, 135, title_alpha))
        draw.text((tx0 + 36, ty0 + 80), "main process bundled (112ms)", fill=(126, 231, 135, title_alpha), font=font_term_code)
        draw.text((tx0, ty0 + 116), "  -> Local:  http://localhost:5173/", fill=(56, 189, 248, title_alpha), font=font_term_code)
        
        # Clickable port pill
        draw.rounded_rectangle([tx0 + 510, ty0 + 104, tx0 + 670, ty0 + 132], radius=12, fill=(34, 197, 94, 40), outline=(34, 197, 94, 200), width=1)
        draw.text((tx0 + 590, ty0 + 118), ":5173 OPEN", fill=(126, 231, 135, title_alpha), font=font_ui_small_bold, anchor="mm")
        
        draw.text((tx0, ty0 + 180), "PS C:\\dev\\bitig>", fill=(125, 211, 252, title_alpha), font=font_term_code)
        draw.text((tx0 + 260, ty0 + 180), "git st", fill=(240, 246, 252, title_alpha), font=font_term_code)
        draw.text((tx0 + 350, ty0 + 180), "atus --short", fill=(100, 116, 139, title_alpha), font=font_term_code)
        if (f // 8) % 2 == 0:
            draw.rectangle([tx0 + 346, ty0 + 168, tx0 + 358, ty0 + 196], fill=(56, 189, 248, title_alpha))

    # =========================================================================
    # SCENE 2: GHOST AUTOCOMPLETE & PATH INTELLIGENCE (Frames 75 - 165 / 2.5s - 5.5s)
    # =========================================================================
    elif f < 165:
        sf = f - 75
        draw_top_feature_banner(draw, "GHOST AUTOCOMPLETE · LOCAL FRECENCY ENGINE", icon_type="lightning")
        
        term_box = [180, 120, WIDTH - 180, 960]
        draw_terminal_frame(draw, term_box)
        
        tx0 = term_box[0] + 40
        ty0 = term_box[1] + 76
        
        draw.text((tx0, ty0), "PS C:\\dev\\bitig>", fill=(125, 211, 252, 255), font=font_term_code)
        
        # Typing simulation: "pnpm build"
        typed_str = "pnpm build"
        char_count = min(len(typed_str), int(sf / 3.2))
        current_typed = typed_str[:char_count]
        
        draw.text((tx0 + 260, ty0), current_typed, fill=(240, 246, 252, 255), font=font_term_code)
        typed_w = int(draw.textlength(current_typed, font=font_term_code))
        
        ghost_candidate = " --win --portable"
        tab_pressed = sf >= 52
        
        if tab_pressed:
            draw.text((tx0 + 260 + typed_w, ty0), ghost_candidate, fill=(240, 246, 252, 255), font=font_term_code)
            if sf < 64:
                flash_alpha = int((1.0 - (sf - 52) / 12.0) * 190)
                draw.rounded_rectangle([tx0 + 250, ty0 - 8, tx0 + 640, ty0 + 36], radius=8, fill=(34, 197, 94, flash_alpha//3), outline=(34, 197, 94, flash_alpha), width=2)
        else:
            if sf > 22:
                draw.text((tx0 + 260 + typed_w, ty0), ghost_candidate, fill=(100, 120, 150, 180), font=font_term_code)
            cx = tx0 + 260 + typed_w
            if (f // 6) % 2 == 0:
                draw.rectangle([cx, ty0 - 4, cx + 12, ty0 + 28], fill=(56, 189, 248, 240))
                
        # Key Indicator pill
        if 25 <= sf < 62:
            draw_key_pill(draw, WIDTH // 2, term_box[1] + 230, "Tab", "Accept Ghost Suggestion")
            
        # Command execution outputs (after tab press)
        if sf >= 56:
            out_f = sf - 56
            lines = [
                ("  vite v7.3.6  building for production...", (100, 116, 139), 0, None),
                ("main process       bundled in 94 ms", (126, 231, 135), 6, "check"),
                ("preload script     bundled in 32 ms", (126, 231, 135), 12, "check"),
                ("renderer assets    bundled in 210 ms", (126, 231, 135), 18, "check"),
                ("-> Output: dist/Bitig-Portable-1.0.4.exe [READY]", (56, 189, 248), 24, None)
            ]
            
            for l_idx, (line_text, line_col, show_at, l_icon) in enumerate(lines):
                if out_f >= show_at:
                    ly = ty0 + 60 + l_idx * 44
                    if l_icon == "check":
                        draw_check(draw, tx0 + 16, ly + 14, 18, (126, 231, 135, 255))
                        draw.text((tx0 + 36, ly), line_text, fill=(*line_col, 255), font=font_term_code)
                    else:
                        draw.text((tx0, ly), line_text, fill=(*line_col, 255), font=font_term_code)
                    
        # Feature highlight card at bottom
        info_y0 = term_box[3] - 160
        draw.rounded_rectangle([tx0, info_y0, term_box[2] - 40, term_box[3] - 40], radius=12, fill=(18, 22, 32, 230), outline=(56, 189, 248, 120), width=1)
        draw.text((tx0 + 24, info_y0 + 34), "Context Aware: Reads package.json scripts, git history, command frecency & path arguments", fill=(210, 225, 245, 255), font=font_ui_bold)
        draw.text((tx0 + 24, info_y0 + 68), "Zero Latency · Sub-millisecond prefix extension · Tab / Right Arrow / Word traversal", fill=(139, 147, 167, 255), font=font_ui_med)

    # =========================================================================
    # SCENE 3: SECRET SHIELD & LIVE PORT SNIFFER (Frames 165 - 255 / 5.5s - 8.5s)
    # =========================================================================
    elif f < 255:
        sf = f - 165
        draw_top_feature_banner(draw, "SECRET SHIELD & LIVE PORT SNIFFER", icon_type="lock")
        
        term_box = [180, 120, WIDTH - 180, 960]
        draw_terminal_frame(draw, term_box)
        
        tx0 = term_box[0] + 40
        ty0 = term_box[1] + 76
        
        # Section A: Secret Shield
        draw.text((tx0, ty0), "PS C:\\dev\\bitig>", fill=(125, 211, 252, 255), font=font_term_code)
        draw.text((tx0 + 260, ty0), "echo $env:STRIPE_SECRET_KEY", fill=(240, 246, 252, 255), font=font_term_code)
        
        if sf >= 10:
            draw.text((tx0 + 20, ty0 + 44), "sk_live_********************************", fill=(245, 158, 11, 255), font=font_term_code)
            
            # Shield Lock Badge
            badge_x = tx0 + 640
            badge_y = ty0 + 36
            draw.rounded_rectangle([badge_x, badge_y, badge_x + 320, badge_y + 40], radius=10, fill=(245, 158, 11, 35), outline=(245, 158, 11, 220), width=1)
            draw_lock(draw, badge_x + 24, badge_y + 20, 18, (251, 191, 36, 255))
            draw.text((badge_x + 46, badge_y + 20), "Masked by Secret Shield", fill=(251, 191, 36, 255), font=font_ui_small_bold, anchor="lm")
            
        # Section B: Port Sniffer
        if sf >= 32:
            py0 = ty0 + 130
            draw.text((tx0, py0), "PS C:\\dev\\bitig>", fill=(125, 211, 252, 255), font=font_term_code)
            draw.text((tx0 + 260, py0), "npm run dev", fill=(240, 246, 252, 255), font=font_term_code)
            
            draw.text((tx0 + 20, py0 + 44), "  -> Local:   http://localhost:5173/", fill=(56, 189, 248, 255), font=font_term_code)
            draw.text((tx0 + 20, py0 + 84), "  -> Network: http://192.168.1.45:5173/", fill=(100, 116, 139, 255), font=font_term_code)
            
            # Glowing Interactive Port Pill
            badge_x0 = tx0 + 540
            badge_y0 = py0 + 36
            badge_x1 = badge_x0 + 210
            badge_y1 = badge_y0 + 42
            
            ripple = (sf * 2) % 30
            draw.rounded_rectangle([badge_x0 - ripple//2, badge_y0 - ripple//2, badge_x1 + ripple//2, badge_y1 + ripple//2], radius=14, outline=(34, 197, 94, int(180 * (1 - ripple/30))), width=1)
            
            draw.rounded_rectangle([badge_x0, badge_y0, badge_x1, badge_y1], radius=12, fill=(34, 197, 94, 45), outline=(34, 197, 94, 240), width=2)
            draw.text(((badge_x0 + badge_x1)//2, (badge_y0 + badge_y1)//2), ":5173 OPEN [Click]", fill=(126, 231, 135, 255), font=font_ui_small_bold, anchor="mm")
            
            # Animated Mouse Cursor Click
            if sf >= 52:
                mx = badge_x0 + 105 + int(math.sin(sf * 0.2) * 4)
                my = badge_y0 + 20 + int(math.cos(sf * 0.2) * 3)
                draw.polygon([(mx, my), (mx, my + 18), (mx + 5, my + 14), (mx + 12, my + 16), (mx + 15, my + 13), (mx + 8, my + 10), (mx + 13, my + 8)], fill=(255, 255, 255, 255), outline=(0, 0, 0, 200))
                
        # Status Card
        card_y0 = term_box[3] - 160
        draw.rounded_rectangle([tx0, card_y0, term_box[2] - 40, term_box[3] - 40], radius=12, fill=(18, 22, 32, 230), outline=(245, 158, 11, 120), width=1)
        draw.text((tx0 + 24, card_y0 + 34), "Automatic Regex Guard: Masks AWS, Stripe, GitHub, OpenAI keys in real-time stream", fill=(251, 191, 36, 255), font=font_ui_bold)
        draw.text((tx0 + 24, card_y0 + 68), "Live Port Sniffer: Detects any listening localhost port and binds 1-click browser launch", fill=(139, 147, 167, 255), font=font_ui_med)

    # =========================================================================
    # SCENE 4: BILGE AI & BETIK RUNBOOKS (Frames 255 - 345 / 8.5s - 11.5s)
    # =========================================================================
    elif f < 345:
        sf = f - 255
        draw_top_feature_banner(draw, "BILGE AI (OLLAMA / BYOK) & BETIK RUNBOOKS", icon_type="ai")
        
        term_box = [180, 120, WIDTH - 180, 960]
        draw_terminal_frame(draw, term_box)
        
        # Terminal Background content (so it looks rich & populated)
        tx0 = term_box[0] + 40
        ty0 = term_box[1] + 76
        draw.text((tx0, ty0), "PS C:\\dev\\bitig> git push origin main", fill=(125, 211, 252, 100), font=font_term_code)
        draw.text((tx0, ty0 + 36), "  ! [rejected] main -> main (fetch first)", fill=(244, 112, 103, 100), font=font_term_code)
        draw.text((tx0, ty0 + 72), "  error: failed to push some refs to 'github.com/sametgurtuna/bitig'", fill=(139, 147, 167, 80), font=font_term_code)
        
        # Sub-part A: Bilge AI Modal (frames 0 - 45 of scene)
        if sf < 45:
            e_modal = ease_out_back(min(1.0, sf / 15.0))
            draw_key_pill(draw, WIDTH // 2, term_box[1] + 36, "Ctrl + I", "Bilge AI Assistant")
            
            mw = 960
            mh = 460
            mx0 = (WIDTH - mw) // 2
            my0 = int(230 + (1.0 - e_modal) * -120)
            mx1 = mx0 + mw
            my1 = my0 + mh
            
            draw_rounded_rect_with_shadow(draw, [mx0, my0, mx1, my1], radius=16, fill=(20, 24, 34, 250), border_color=(168, 85, 247, 200), border_width=2, shadow_blur=24)
            
            # Modal Header
            draw_sparkle(draw, mx0 + 34, my0 + 36, 22, (210, 168, 255, 255))
            draw.text((mx0 + 54, my0 + 36), "Bitig Bilge AI", fill=(210, 168, 255, 255), font=font_ui_bold, anchor="lm")
            
            draw.rounded_rectangle([mx0 + 200, my0 + 20, mx0 + 410, my0 + 52], radius=10, fill=(34, 197, 94, 30), outline=(34, 197, 94, 180), width=1)
            draw.text((mx0 + 305, my0 + 36), "ollama · llama3 · local", fill=(126, 231, 135, 255), font=font_ui_small_bold, anchor="mm")
            
            # Prompt Box
            draw.text((mx0 + 30, my0 + 84), "USER QUERY", fill=(100, 116, 139, 255), font=font_ui_small_bold)
            draw.rounded_rectangle([mx0 + 30, my0 + 98, mx1 - 30, my0 + 150], radius=8, fill=(13, 16, 22, 255), outline=(168, 85, 247, 160), width=1)
            draw.text((mx0 + 46, my0 + 124), "undo my last git commit but keep staged changes", fill=(240, 246, 252, 255), font=font_term_code_small, anchor="lm")
            
            # Generated Command Box
            draw.text((mx0 + 30, my0 + 180), "SUGGESTED COMMAND", fill=(100, 116, 139, 255), font=font_ui_small_bold)
            draw.rounded_rectangle([mx0 + 30, my0 + 194, mx1 - 30, my0 + 264], radius=8, fill=(13, 16, 22, 255), outline=(34, 197, 94, 180), width=2)
            draw.text((mx0 + 46, my0 + 229), "$ git reset --soft HEAD~1", fill=(126, 231, 135, 255), font=font_term_code, anchor="lm")
            
            # Explain Card
            draw.text((mx0 + 30, my0 + 294), "WHY:", fill=(100, 116, 139, 255), font=font_ui_small_bold)
            draw.text((mx0 + 80, my0 + 294), "--soft moves the branch pointer back 1 commit without touching index files.", fill=(203, 213, 225, 255), font=font_ui_small)
            
            # Footer Action
            draw.line([(mx0, my1 - 60), (mx1, my1 - 60)], fill=(38, 44, 58, 255), width=1)
            draw.rounded_rectangle([mx0 + 30, my1 - 44, mx0 + 110, my1 - 16], radius=6, fill=(30, 36, 48, 255))
            draw.text((mx0 + 70, my1 - 30), "Enter", fill=(240, 246, 252, 255), font=font_ui_small_bold, anchor="mm")
            draw.text((mx0 + 130, my1 - 30), "Insert into terminal", fill=(148, 163, 184, 255), font=font_ui_small, anchor="lm")
            draw.text((mx1 - 30, my1 - 30), "100% Private · Zero Cloud Keys Sent", fill=(126, 231, 135, 255), font=font_ui_small_bold, anchor="rm")
            
        # Sub-part B: Betik Runbooks (frames 45 - 90 of scene)
        else:
            bf = sf - 45
            e_modal = ease_out_back(min(1.0, bf / 15.0))
            draw_key_pill(draw, WIDTH // 2, term_box[1] + 36, "Ctrl + Shift + B", "Betik Parametric Runbooks")
            
            mw = 960
            mh = 480
            mx0 = (WIDTH - mw) // 2
            my0 = int(230 + (1.0 - e_modal) * -120)
            mx1 = mx0 + mw
            my1 = my0 + mh
            
            draw_rounded_rect_with_shadow(draw, [mx0, my0, mx1, my1], radius=16, fill=(20, 24, 34, 250), border_color=(56, 189, 248, 200), border_width=2, shadow_blur=24)
            
            # Header
            draw_arrow_prompt(draw, mx0 + 34, my0 + 36, 16, (56, 189, 248, 255))
            draw.text((mx0 + 54, my0 + 36), "Bitig Betik Runbooks", fill=(56, 189, 248, 255), font=font_ui_bold, anchor="lm")
            draw.text((mx0 + 260, my0 + 36), "Deploy Release Workflow", fill=(203, 213, 225, 255), font=font_ui_med, anchor="lm")
            
            fields = [
                ("{{environment}}", "production"),
                ("{{release_tag}}", "v1.0.4"),
                ("{{confirm}}", "true (run tests first)")
            ]
            
            for f_idx, (var_name, val_str) in enumerate(fields):
                fy0 = my0 + 78 + f_idx * 64
                draw.text((mx0 + 30, fy0 + 16), var_name, fill=(210, 168, 255, 255), font=font_term_code_small, anchor="lm")
                draw.rounded_rectangle([mx0 + 240, fy0, mx1 - 30, fy0 + 44], radius=8, fill=(13, 16, 22, 255), outline=(56, 189, 248, 120), width=1)
                draw.text((mx0 + 260, fy0 + 22), val_str, fill=(240, 246, 252, 255), font=font_term_code_small, anchor="lm")
                
            prev_y0 = my0 + 284
            draw.text((mx0 + 30, prev_y0), "LIVE COMMAND PREVIEW", fill=(100, 116, 139, 255), font=font_ui_small_bold)
            draw.rounded_rectangle([mx0 + 30, prev_y0 + 16, mx1 - 30, prev_y0 + 72], radius=8, fill=(13, 16, 22, 255), outline=(34, 197, 94, 180), width=2)
            draw.text((mx0 + 46, prev_y0 + 44), "$ ./deploy.sh --env production --tag v1.0.4 --confirm", fill=(126, 231, 135, 255), font=font_term_code_small, anchor="lm")
            
            draw.line([(mx0, my1 - 60), (mx1, my1 - 60)], fill=(38, 44, 58, 255), width=1)
            draw.text((mx0 + 30, my1 - 30), "Saved in local JSON · Shareable with team · Zero cloud dependency", fill=(148, 163, 184, 255), font=font_ui_small, anchor="lm")

    # =========================================================================
    # SCENE 5: SPLIT PANES & QUAKE HUD (Frames 345 - 405 / 11.5s - 13.5s)
    # =========================================================================
    elif f < 405:
        sf = f - 345
        draw_top_feature_banner(draw, "MULTI-PANE PRODUCTIVITY & QUAKE HUD", icon_type="panes")
        
        term_box = [180, 120, WIDTH - 180, 960]
        draw_terminal_frame(draw, term_box)
        
        grid_x0 = term_box[0] + 16
        grid_y0 = term_box[1] + 54
        grid_x1 = term_box[2] - 16
        grid_y1 = term_box[3] - 40
        
        mid_x = (grid_x0 + grid_x1) // 2
        mid_y = (grid_y0 + grid_y1) // 2
        
        # Dividing split lines with neon cyan glow
        draw.line([(mid_x, grid_y0), (mid_x, grid_y1)], fill=(56, 189, 248, 180), width=2)
        draw.line([(grid_x0, mid_y), (grid_x1, mid_y)], fill=(56, 189, 248, 180), width=2)
        
        # Pane 1: Top-Left (Vite Server)
        p1_x, p1_y = grid_x0 + 16, grid_y0 + 16
        draw.text((p1_x, p1_y), "PS C:\\dev\\bitig> npm run dev", fill=(125, 211, 252, 255), font=font_term_code_small)
        draw.text((p1_x, p1_y + 32), "  vite v7.3.6 dev server running", fill=(100, 116, 139, 255), font=font_term_code_tiny)
        draw.text((p1_x, p1_y + 58), "  -> Local: http://localhost:5173/", fill=(126, 231, 135, 255), font=font_term_code_tiny)
        draw.text((p1_x, p1_y + 84), "  [OK] 14 modules transformed", fill=(56, 189, 248, 255), font=font_term_code_tiny)
        
        # Pane 2: Top-Right (Git Status & Branches)
        p2_x, p2_y = mid_x + 16, grid_y0 + 16
        draw.text((p2_x, p2_y), "PS C:\\dev\\bitig> git status", fill=(125, 211, 252, 255), font=font_term_code_small)
        draw.text((p2_x, p2_y + 32), "On branch main (up to date)", fill=(126, 231, 135, 255), font=font_term_code_tiny)
        draw.text((p2_x, p2_y + 58), "M src/renderer/autocomplete.ts", fill=(245, 158, 11, 255), font=font_term_code_tiny)
        draw.text((p2_x, p2_y + 84), "M src/main/ports.ts", fill=(245, 158, 11, 255), font=font_term_code_tiny)
        
        # Pane 3: Bottom-Left (Docker Logs)
        p3_x, p3_y = grid_x0 + 16, mid_y + 16
        draw.text((p3_x, p3_y), "PS C:\\dev\\bitig> docker compose up", fill=(125, 211, 252, 255), font=font_term_code_small)
        draw.text((p3_x, p3_y + 32), "[+] Running 3/3", fill=(56, 189, 248, 255), font=font_term_code_tiny)
        draw_check(draw, p3_x + 10, p3_y + 66, 12, (126, 231, 135, 255))
        draw.text((p3_x + 24, p3_y + 58), "Container postgres-db  Created", fill=(126, 231, 135, 255), font=font_term_code_tiny)
        draw_check(draw, p3_x + 10, p3_y + 92, 12, (126, 231, 135, 255))
        draw.text((p3_x + 24, p3_y + 84), "Container redis-cache  Created", fill=(126, 231, 135, 255), font=font_term_code_tiny)
        
        # Pane 4: Bottom-Right (Cockpit System HUD)
        p4_x, p4_y = mid_x + 16, mid_y + 16
        draw_lightning(draw, p4_x + 10, p4_y + 10, 16, (210, 168, 255, 255))
        draw.text((p4_x + 24, p4_y), "BITIG COCKPIT SURFACE", fill=(210, 168, 255, 255), font=font_term_code_small)
        draw.text((p4_x, p4_y + 34), "CPU: 4.2%  ·  RAM: 1.8 GB  ·  Panes: 4", fill=(203, 213, 225, 255), font=font_term_code_tiny)
        
        draw.rounded_rectangle([p4_x, p4_y + 64, p4_x + 114, p4_y + 92], radius=8, fill=(34, 197, 94, 35), outline=(34, 197, 94, 200), width=1)
        draw.text((p4_x + 57, p4_y + 78), ":5173 (Vite)", fill=(126, 231, 135, 255), font=font_ui_small_bold, anchor="mm")
        draw.rounded_rectangle([p4_x + 124, p4_y + 64, p4_x + 244, p4_y + 92], radius=8, fill=(56, 189, 248, 35), outline=(56, 189, 248, 200), width=1)
        draw.text((p4_x + 184, p4_y + 78), ":5432 (PgSQL)", fill=(56, 189, 248, 255), font=font_ui_small_bold, anchor="mm")
        
        # Quake Badge overlay
        draw_key_pill(draw, WIDTH // 2, term_box[3] - 80, "Win + ~", "Quake Dropdown HUD")

    # =========================================================================
    # SCENE 6: OUTRO & CALL TO ACTION (Frames 405 - 450 / 13.5s - 15.0s)
    # =========================================================================
    else:
        sf = f - 405
        e_out = ease_out_back(min(1.0, sf / 18.0))
        
        # Dimmed terminal in background as a sleek pedestal
        term_box = [220, 460, WIDTH - 220, 1020]
        draw_terminal_frame(draw, term_box, opacity=65)
        
        title_y = int(140 + (1.0 - e_out) * -70)
        draw.text((WIDTH // 2, title_y), "B I T I G", fill=(56, 189, 248, 255), font=font_title_huge, anchor="mm")
        draw.text((WIDTH // 2, title_y + 70), "The Modern, Keyboard-First Windows Terminal", fill=(240, 246, 252, 255), font=font_title, anchor="mm")
        draw.text((WIDTH // 2, title_y + 124), "Fast. Private. Hackable. Built for Developers.", fill=(148, 163, 184, 255), font=font_subtitle, anchor="mm")
        
        # Call to Action Cards
        card_w = 460
        card_h = 160
        card_y = title_y + 190
        
        # Card 1: GitHub Star
        c1_x0 = WIDTH // 2 - card_w - 30
        c1_x1 = c1_x0 + card_w
        draw_rounded_rect_with_shadow(draw, [c1_x0, card_y, c1_x1, card_y + card_h], radius=16, fill=(18, 22, 32, 245), border_color=(251, 191, 36, 220), border_width=2)
        draw_star(draw, c1_x0 + 130, card_y + 40, 24, (251, 191, 36, 255))
        draw.text((c1_x0 + 150, card_y + 40), "STAR ON GITHUB", fill=(251, 191, 36, 255), font=font_feature_badge, anchor="lm")
        draw.text((c1_x0 + card_w//2, card_y + 88), "github.com/sametgurtuna/bitig", fill=(240, 246, 252, 255), font=font_ui_bold, anchor="mm")
        draw.text((c1_x0 + card_w//2, card_y + 122), "Open Source · MIT License", fill=(148, 163, 184, 255), font=font_ui_small, anchor="mm")
        
        # Card 2: Install Command
        c2_x0 = WIDTH // 2 + 30
        c2_x1 = c2_x0 + card_w
        draw_rounded_rect_with_shadow(draw, [c2_x0, card_y, c2_x1, card_y + card_h], radius=16, fill=(18, 22, 32, 245), border_color=(56, 189, 248, 220), border_width=2)
        draw_lightning(draw, c2_x0 + 110, card_y + 40, 24, (56, 189, 248, 255))
        draw.text((c2_x0 + 130, card_y + 40), "INSTALL VIA WINGET", fill=(56, 189, 248, 255), font=font_feature_badge, anchor="lm")
        draw.text((c2_x0 + card_w//2, card_y + 88), "winget install bitig", fill=(126, 231, 135, 255), font=font_term_code, anchor="mm")
        draw.text((c2_x0 + card_w//2, card_y + 122), "or download portable .exe", fill=(148, 163, 184, 255), font=font_ui_small, anchor="mm")
        
        # Bottom Tagline Pill
        pill_w = 480
        pill_h = 56
        px0 = (WIDTH - pill_w) // 2
        py0 = HEIGHT - 180
        draw.rounded_rectangle([px0, py0, px0 + pill_w, py0 + pill_h], radius=18, fill=(168, 85, 247, 30), outline=(192, 132, 252, 180), width=2)
        draw_sparkle(draw, px0 + 45, py0 + 28, 20, (240, 171, 252, 255))
        draw.text((px0 + 70, py0 + 28), "Try Bitig Today · 100% Free", fill=(240, 171, 252, 255), font=font_banner, anchor="lm")

    # =========================================================================
    # GLOBAL TIMELINE PROGRESS BAR (Bottom 10px)
    # =========================================================================
    prog = (f + 1) / float(TOTAL_FRAMES)
    bar_h = 10
    draw.rectangle([0, HEIGHT - bar_h, WIDTH, HEIGHT], fill=(14, 18, 26, 255))
    draw.rectangle([0, HEIGHT - bar_h, int(WIDTH * prog), HEIGHT], fill=(56, 189, 248, 255))
    tip_x = int(WIDTH * prog)
    draw.rectangle([max(0, tip_x - 6), HEIGHT - bar_h - 2, tip_x, HEIGHT], fill=(240, 246, 252, 255))

    return img


def generate_videos():
    os.makedirs("dist/marketing", exist_ok=True)
    mp4_out = "dist/marketing/bitig-demo-15s.mp4"
    mp4_720p_out = "dist/marketing/bitig-demo-720p.mp4"
    mp4_square_out = "dist/marketing/bitig-demo-square.mp4"
    gif_out = "dist/marketing/bitig-demo-15s.gif"
    
    print(f"🎬 Starting 15-second marketing demo render: {TOTAL_FRAMES} frames @ {FPS} FPS...")
    
    # 1. Render 1080p MP4
    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{WIDTH}x{HEIGHT}",
        "-pix_fmt", "rgba",
        "-r", str(FPS),
        "-i", "-",
        "-an",
        "-vcodec", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "medium",
        "-crf", "17",
        mp4_out
    ]
    
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    
    for f in range(TOTAL_FRAMES):
        if f % 30 == 0:
            print(f"  Rendering frame {f}/{TOTAL_FRAMES} ({(f/TOTAL_FRAMES)*100:.0f}%)...")
        frame_img = render_frame(f)
        proc.stdin.write(frame_img.tobytes())
        
    proc.stdin.close()
    proc.wait()
    print(f"✅ Master 1080p MP4 generated: {mp4_out} (Exit code {proc.returncode})")
    
    # 2. Render 720p MP4 (optimized for web playback & instant loading)
    print("🎬 Generating 720p version...")
    cmd_720 = [
        "ffmpeg", "-y",
        "-i", mp4_out,
        "-vf", "scale=1280:720:flags=lanczos",
        "-c:v", "libx264",
        "-crf", "19",
        "-pix_fmt", "yuv420p",
        mp4_720p_out
    ]
    subprocess.run(cmd_720, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ 720p MP4 generated: {mp4_720p_out}")
    
    # 3. Render 1:1 Square MP4 (ideal for mobile Twitter feeds & Instagram)
    print("🎬 Generating 1080x1080 Square version...")
    cmd_square = [
        "ffmpeg", "-y",
        "-i", mp4_out,
        "-vf", "crop=1080:1080:(in_w-1080)/2:0",
        "-c:v", "libx264",
        "-crf", "19",
        "-pix_fmt", "yuv420p",
        mp4_square_out
    ]
    subprocess.run(cmd_square, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ Square MP4 generated: {mp4_square_out}")
    
    # 4. Render High-Quality Animated GIF with custom Palette
    print("🎬 Generating high-quality animated GIF with custom palette...")
    cmd_gif = [
        "ffmpeg", "-y",
        "-i", mp4_out,
        "-vf", "fps=20,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128:reserve_transparent=0[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
        gif_out
    ]
    subprocess.run(cmd_gif, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ Animated GIF generated: {gif_out}")
    
    # Check file sizes
    for path in [mp4_out, mp4_720p_out, mp4_square_out, gif_out]:
        if os.path.exists(path):
            size_mb = os.path.getsize(path) / (1024 * 1024)
            print(f"📦 {path}: {size_mb:.2f} MB")

if __name__ == "__main__":
    generate_videos()
