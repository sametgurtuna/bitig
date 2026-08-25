"""
Bitig AAA-Grade 15-Second Marketing Video & GIF Generator
Renders a 1920x1080 30FPS hyper-polished product trailer with authentic Oh-My-Posh prompts,
real terminal logs, animated ghost text, secret shield, Bilge AI glass HUD, Betik runbooks,
and 4-way split panes.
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
TOTAL_FRAMES = 450  # 15.0s

# Fonts
FONT_CODE_PATH = "C:/Windows/Fonts/CascadiaCode.ttf"
FONT_UI_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_UI_REG = "C:/Windows/Fonts/segoeui.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except:
        return ImageFont.load_default()

font_brand = get_font(FONT_UI_BOLD, 74)
font_title = get_font(FONT_UI_BOLD, 42)
font_subtitle = get_font(FONT_UI_REG, 24)
font_banner = get_font(FONT_UI_BOLD, 22)
font_badge = get_font(FONT_UI_BOLD, 18)
font_ui_bold = get_font(FONT_UI_BOLD, 20)
font_ui_reg = get_font(FONT_UI_REG, 20)

font_term = get_font(FONT_CODE_PATH, 22)
font_term_bold = get_font(FONT_CODE_PATH, 22)
font_term_sm = get_font(FONT_CODE_PATH, 18)
font_term_xs = get_font(FONT_CODE_PATH, 15)

font_key = get_font(FONT_CODE_PATH, 20)
font_ui_sm = get_font(FONT_UI_REG, 15)
font_ui_sm_bold = get_font(FONT_UI_BOLD, 15)

# Pre-generate High-End Dark Studio Mesh Background
def create_studio_mesh():
    base = Image.new("RGBA", (WIDTH, HEIGHT), (8, 10, 15, 255))
    
    # Subtle dark grid on base layer
    bdraw = ImageDraw.Draw(base)
    for x in range(0, WIDTH, 48):
        bdraw.line([(x, 0), (x, HEIGHT)], fill=(15, 19, 28, 255), width=1)
    for y in range(0, HEIGHT, 48):
        bdraw.line([(0, y), (WIDTH, y)], fill=(15, 19, 28, 255), width=1)
        
    glow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    
    # Top-left cyan spotlight
    gdraw.ellipse([80, 40, 780, 740], fill=(14, 165, 233, 48))
    # Bottom-right purple spotlight
    gdraw.ellipse([1180, 360, 1880, 1040], fill=(168, 85, 247, 42))
    # Center ambient indigo
    gdraw.ellipse([650, 260, 1280, 820], fill=(99, 102, 241, 24))
    
    blurred = glow.filter(ImageFilter.GaussianBlur(120))
    return Image.alpha_composite(base, blurred)

STUDIO_BG = create_studio_mesh()

def ease_out_back(x):
    c1 = 1.70158
    c3 = c1 + 1
    return 1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2)

# Vector Icon Drawing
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

def draw_arrow(d, cx, cy, s, col):
    d.polygon([(cx - s*0.25, cy - s*0.35), (cx + s*0.25, cy), (cx - s*0.25, cy + s*0.35)], fill=col)

def draw_rounded_rect_shadow(draw, bbox, radius, fill, border_color=None, border_width=1, shadow_blur=16, shadow_alpha=120):
    if shadow_blur > 0:
        sx0, sy0, sx1, sy1 = bbox
        for i in range(shadow_blur, 0, -4):
            a = int(shadow_alpha * (1.0 - i / shadow_blur) * 0.45)
            draw.rounded_rectangle(
                [sx0 - i, sy0 + 6 - i//2, sx1 + i, sy1 + 10 + i],
                radius=radius + i,
                fill=(0, 0, 0, a)
            )
    draw.rounded_rectangle(bbox, radius=radius, fill=fill, outline=border_color, width=border_width)

def draw_top_banner(draw, title, subtitle="", icon_type="lightning"):
    pw = 820
    ph = 52
    x0 = (WIDTH - pw) // 2
    y0 = 30
    x1 = x0 + pw
    y1 = y0 + ph
    
    draw.rounded_rectangle([x0 - 2, y0 - 2, x1 + 2, y1 + 2], radius=26, fill=(56, 189, 248, 20))
    draw.rounded_rectangle([x0, y0, x1, y1], radius=26, fill=(15, 18, 26, 245), outline=(56, 189, 248, 170), width=2)
    
    ix = x0 + 38
    iy = y0 + ph // 2
    
    if icon_type == "lightning":
        draw_lightning(draw, ix, iy, 20, (56, 189, 248, 255))
    elif icon_type == "lock":
        draw_lock(draw, ix, iy, 20, (245, 158, 11, 255))
    elif icon_type == "ai":
        draw_sparkle(draw, ix, iy, 20, (210, 168, 255, 255))
    elif icon_type == "panes":
        draw_sparkle(draw, ix, iy, 20, (56, 189, 248, 255))
        
    draw.text((x0 + 66, iy), title, fill=(240, 246, 252, 255), font=font_banner, anchor="lm")

def draw_terminal_window(draw, bbox, active_tab="bitig", tabs=None, opacity=255):
    x0, y0, x1, y1 = bbox
    r = 16
    
    # Body
    draw_rounded_rect_shadow(draw, bbox, radius=r, fill=(11, 14, 20, opacity), border_color=(38, 44, 58, opacity), border_width=2, shadow_blur=24)
    
    # Titlebar
    tb_h = 42
    draw.rounded_rectangle([x0, y0, x1, y0 + tb_h], radius=r, fill=(16, 19, 27, opacity))
    draw.rectangle([x0, y0 + r, x1, y0 + tb_h], fill=(16, 19, 27, opacity))
    draw.line([(x0, y0 + tb_h), (x1, y0 + tb_h)], fill=(28, 33, 44, opacity), width=1)
    
    # Traffic buttons (macOS/modern Windows hybrid)
    # Windows style controls on right
    cx = x1 - 32
    cy = y0 + 21
    draw.line([(cx - 4, cy - 4), (cx + 4, cy + 4)], fill=(139, 147, 167, opacity), width=1)
    draw.line([(cx + 4, cy - 4), (cx - 4, cy + 4)], fill=(139, 147, 167, opacity), width=1)
    mx = cx - 26
    draw.rectangle([(mx - 4, cy - 4), (mx + 4, cy + 4)], outline=(139, 147, 167, opacity), width=1)
    minx = mx - 26
    draw.line([(minx - 4, cy), (minx + 4, cy)], fill=(139, 147, 167, opacity), width=1)
    
    # Tabs
    if tabs is None:
        tabs = [("bitig", True), ("api", False), ("wsl: ubuntu", False)]
        
    cur_x = x0 + 16
    for tab_name, is_act in tabs:
        tw = int(draw.textlength(tab_name, font=font_ui_sm_bold)) + 52
        th = 28
        ty = y0 + 7
        if is_act:
            draw.rounded_rectangle([cur_x, ty, cur_x + tw, ty + th], radius=7, fill=(11, 14, 20, opacity), outline=(56, 189, 248, int(opacity*0.6)), width=1)
            draw.rounded_rectangle([cur_x + 8, ty + 2, cur_x + tw - 8, ty + 4], radius=2, fill=(56, 189, 248, opacity))
            draw_arrow(draw, cur_x + 14, ty + 14, 10, (56, 189, 248, opacity))
            draw.text((cur_x + 24, ty + 14), tab_name, fill=(240, 246, 252, opacity), font=font_ui_sm_bold, anchor="lm")
            draw.text((cur_x + tw - 12, ty + 13), "x", fill=(139, 147, 167, opacity), font=font_ui_sm, anchor="mm")
        else:
            draw.rounded_rectangle([cur_x, ty, cur_x + tw, ty + th], radius=7, fill=(18, 22, 32, int(opacity*0.6)))
            draw_arrow(draw, cur_x + 14, ty + 14, 8, (100, 116, 139, opacity))
            draw.text((cur_x + 24, ty + 14), tab_name, fill=(139, 147, 167, int(opacity*0.8)), font=font_ui_sm, anchor="lm")
            draw.text((cur_x + tw - 12, ty + 13), "x", fill=(75, 82, 99, opacity), font=font_ui_sm, anchor="mm")
        cur_x += tw + 6
        
    draw.text((cur_x + 6, y0 + 21), "+", fill=(139, 147, 167, opacity), font=font_ui_bold, anchor="mm")
    
    # Status bar
    sb_h = 30
    sby0 = y1 - sb_h
    draw.rounded_rectangle([x0, sby0, x1, y1], radius=r, fill=(16, 19, 27, opacity))
    draw.rectangle([x0, sby0, x1, y1 - r], fill=(16, 19, 27, opacity))
    draw.line([(x0, sby0), (x1, sby0)], fill=(28, 33, 44, opacity), width=1)
    
    draw.text((x0 + 16, sby0 + 15), "PowerShell 7.4.2", fill=(139, 147, 167, opacity), font=font_ui_sm, anchor="lm")
    draw.text((x0 + 160, sby0 + 15), "UTF-8", fill=(100, 110, 130, opacity), font=font_ui_sm, anchor="lm")
    draw_lightning(draw, x0 + 236, sby0 + 15, 12, (56, 189, 248, opacity))
    draw.text((x0 + 250, sby0 + 15), "ConPTY Native", fill=(56, 189, 248, opacity), font=font_ui_sm_bold, anchor="lm")
    
    draw_lock(draw, x1 - 200, sby0 + 15, 12, (126, 231, 135, opacity))
    draw.text((x1 - 184, sby0 + 15), "100% Local · No Telemetry", fill=(126, 231, 135, opacity), font=font_ui_sm_bold, anchor="lm")

def draw_key_pill(draw, cx, cy, key_text, desc=""):
    kw = int(draw.textlength(key_text, font=font_key)) + 26
    dw = int(draw.textlength(desc, font=font_ui_bold)) + 18 if desc else 0
    tot_w = kw + dw + (14 if desc else 0)
    kh = 42
    x0 = cx - tot_w // 2
    y0 = cy - kh // 2
    x1 = x0 + tot_w
    y1 = y0 + kh
    
    draw.rounded_rectangle([x0 - 3, y0 - 3, x1 + 3, y1 + 3], radius=13, fill=(168, 85, 247, 35))
    draw.rounded_rectangle([x0, y0, x1, y1], radius=11, fill=(24, 16, 38, 245), outline=(192, 132, 252, 220), width=2)
    
    draw.rounded_rectangle([x0 + 5, y0 + 5, x0 + 5 + kw, y1 - 5], radius=7, fill=(42, 25, 68, 255), outline=(210, 168, 255, 180), width=1)
    draw.text((x0 + 5 + kw//2, cy), key_text, fill=(240, 171, 252, 255), font=font_key, anchor="mm")
    
    if desc:
        draw.text((x0 + kw + 15, cy), desc, fill=(255, 255, 255, 255), font=font_ui_bold, anchor="lm")

# Oh My Posh Prompt Drawer
def draw_prompt(draw, x, y, user="samet", folder="bitig", branch="main", opacity=255):
    # Segment 1: User/OS badge
    s1_w = int(draw.textlength(f" {user} ", font=font_term_sm)) + 12
    draw.rounded_rectangle([x, y, x + s1_w, y + 26], radius=4, fill=(56, 189, 248, opacity))
    draw.text((x + s1_w//2, y + 13), user, fill=(10, 14, 22, opacity), font=font_term_sm, anchor="mm")
    
    # Segment 2: Folder badge
    x2 = x + s1_w + 2
    s2_w = int(draw.textlength(f" ~/{folder} ", font=font_term_sm)) + 12
    draw.rounded_rectangle([x2, y, x2 + s2_w, y + 26], radius=4, fill=(99, 102, 241, opacity))
    draw.text((x2 + s2_w//2, y + 13), f"~/{folder}", fill=(255, 255, 255, opacity), font=font_term_sm, anchor="mm")
    
    # Segment 3: Git Branch badge
    x3 = x2 + s2_w + 2
    s3_w = int(draw.textlength(f" git:{branch} ", font=font_term_sm)) + 12
    draw.rounded_rectangle([x3, y, x3 + s3_w, y + 26], radius=4, fill=(34, 197, 94, opacity))
    draw.text((x3 + s3_w//2, y + 13), f"git:{branch}", fill=(10, 14, 22, opacity), font=font_term_sm, anchor="mm")
    
    # Prompt Arrow
    x4 = x3 + s3_w + 10
    draw_arrow(draw, x4, y + 13, 14, (56, 189, 248, opacity))
    return x4 + 14


# Master Frame Renderer
def render_frame(f):
    img = STUDIO_BG.copy()
    draw = ImageDraw.Draw(img, "RGBA")
    
    # =========================================================================
    # SCENE 1: THE HERO HOOK (Frames 0 - 75 / 0.0s - 2.5s)
    # =========================================================================
    if f < 75:
        e_in = ease_out_back(min(1.0, f / 32.0))
        title_y = int(112 + (1.0 - e_in) * -60)
        title_alpha = int(min(255, f * 15))
        
        # Big Brand Title
        draw.text((WIDTH // 2, title_y), "B I T I G", fill=(56, 189, 248, title_alpha), font=font_brand, anchor="mm")
        draw.text((WIDTH // 2, title_y + 64), "The Intelligent Windows Terminal You Deserve", fill=(240, 246, 252, title_alpha), font=font_subtitle, anchor="mm")
        
        # 3 Value Badges
        badge_y = title_y + 124
        badges = [
            ("100% Local & Fast", (56, 189, 248), "lightning"),
            ("Zero Cloud / Zero Telemetry", (126, 231, 135), "lock"),
            ("Ghost Autocomplete & AI", (210, 168, 255), "ai")
        ]
        
        badge_xs = [WIDTH//2 - 400, WIDTH//2, WIDTH//2 + 400]
        for idx, (b_text, b_col, b_icon) in enumerate(badges):
            b_alpha = int(min(255, max(0, (f - 6 - idx*5) * 18)))
            bx = badge_xs[idx]
            bw = 340
            draw.rounded_rectangle([bx - bw//2, badge_y - 22, bx + bw//2, badge_y + 22], radius=12, fill=(16, 20, 28, b_alpha), outline=(*b_col, int(b_alpha*0.7)), width=2)
            
            ix = bx - bw//2 + 28
            if b_icon == "lightning":
                draw_lightning(draw, ix, badge_y, 18, (*b_col, b_alpha))
            elif b_icon == "lock":
                draw_lock(draw, ix, badge_y, 18, (*b_col, b_alpha))
            elif b_icon == "ai":
                draw_sparkle(draw, ix, badge_y, 18, (*b_col, b_alpha))
                
            draw.text((bx + 8, badge_y), b_text, fill=(*b_col, b_alpha), font=font_badge, anchor="mm")
            
        # Terminal Window sliding up
        term_y_off = int((1.0 - e_in) * 380)
        term_box = [190, 400 + term_y_off, WIDTH - 190, 1010 + term_y_off]
        draw_terminal_window(draw, term_box, opacity=title_alpha)
        
        tx0 = term_box[0] + 36
        ty0 = term_box[1] + 68
        
        # Line 1: Oh My Posh Prompt + command
        cmd_x = draw_prompt(draw, tx0, ty0, user="samet", folder="bitig", branch="main", opacity=title_alpha)
        draw.text((cmd_x, ty0 + 2), "npm run dev", fill=(240, 246, 252, title_alpha), font=font_term)
        
        # Build logs
        draw.text((tx0 + 12, ty0 + 44), "vite v7.3.6 building for development...", fill=(100, 116, 139, title_alpha), font=font_term_sm)
        draw_check(draw, tx0 + 24, ty0 + 82, 16, (126, 231, 135, title_alpha))
        draw.text((tx0 + 40, ty0 + 72), "main process bundled successfully (112ms)", fill=(126, 231, 135, title_alpha), font=font_term_sm)
        draw_check(draw, tx0 + 24, ty0 + 110, 16, (126, 231, 135, title_alpha))
        draw.text((tx0 + 40, ty0 + 100), "preload scripts bundled successfully (34ms)", fill=(126, 231, 135, title_alpha), font=font_term_sm)
        draw.text((tx0 + 12, ty0 + 130), "-> Local:  http://localhost:5173/", fill=(56, 189, 248, title_alpha), font=font_term_sm)
        
        # Live Port Badge
        draw.rounded_rectangle([tx0 + 450, ty0 + 120, tx0 + 600, ty0 + 146], radius=10, fill=(34, 197, 94, 40), outline=(34, 197, 94, 200), width=1)
        draw.text((tx0 + 525, ty0 + 133), ":5173 OPEN", fill=(126, 231, 135, title_alpha), font=font_ui_sm_bold, anchor="mm")
        
        # Line 2: Prompt 2 with typing preview
        p2_y = ty0 + 180
        cmd2_x = draw_prompt(draw, tx0, p2_y, user="samet", folder="bitig", branch="main", opacity=title_alpha)
        draw.text((cmd2_x, p2_y + 2), "git st", fill=(240, 246, 252, title_alpha), font=font_term)
        draw.text((cmd2_x + 90, p2_y + 2), "atus --short", fill=(100, 116, 139, title_alpha), font=font_term)
        if (f // 8) % 2 == 0:
            draw.rectangle([cmd2_x + 86, p2_y - 2, cmd2_x + 98, p2_y + 24], fill=(56, 189, 248, title_alpha))

    # =========================================================================
    # SCENE 2: GHOST AUTOCOMPLETE & PATH INTELLIGENCE (Frames 75 - 165 / 2.5s - 5.5s)
    # =========================================================================
    elif f < 165:
        sf = f - 75
        draw_top_banner(draw, "GHOST AUTOCOMPLETE · LOCAL FRECENCY ENGINE", icon_type="lightning")
        
        term_box = [190, 110, WIDTH - 190, 960]
        draw_terminal_window(draw, term_box)
        
        tx0 = term_box[0] + 36
        ty0 = term_box[1] + 70
        
        # Previous history
        cmd_prev = draw_prompt(draw, tx0, ty0, user="samet", folder="bitig", branch="main")
        draw.text((cmd_prev, ty0 + 2), "git status", fill=(240, 246, 252, 255), font=font_term)
        draw.text((tx0 + 12, ty0 + 38), "On branch main (up to date)", fill=(126, 231, 135, 255), font=font_term_sm)
        draw.text((tx0 + 12, ty0 + 64), "Changes not staged: src/renderer/autocomplete.ts", fill=(245, 158, 11, 255), font=font_term_sm)
        
        # Active Prompt Line
        active_y = ty0 + 114
        cmd_x = draw_prompt(draw, tx0, active_y, user="samet", folder="bitig", branch="main")
        
        typed_str = "pnpm build"
        char_count = min(len(typed_str), int(sf / 3.0))
        cur_typed = typed_str[:char_count]
        
        draw.text((cmd_x, active_y + 2), cur_typed, fill=(240, 246, 252, 255), font=font_term)
        typed_w = int(draw.textlength(cur_typed, font=font_term))
        
        ghost_candidate = " --win --portable"
        tab_pressed = sf >= 50
        
        if tab_pressed:
            draw.text((cmd_x + typed_w, active_y + 2), ghost_candidate, fill=(240, 246, 252, 255), font=font_term)
            if sf < 62:
                flash_a = int((1.0 - (sf - 50) / 12.0) * 190)
                draw.rounded_rectangle([cmd_x - 8, active_y - 6, cmd_x + typed_w + 320, active_y + 32], radius=8, fill=(34, 197, 94, flash_a//3), outline=(34, 197, 94, flash_a), width=2)
        else:
            if sf > 20:
                draw.text((cmd_x + typed_w, active_y + 2), ghost_candidate, fill=(100, 120, 150, 180), font=font_term)
            cx = cmd_x + typed_w
            if (f // 6) % 2 == 0:
                draw.rectangle([cx, active_y - 2, cx + 12, active_y + 26], fill=(56, 189, 248, 240))
                
        # Key Indicator pill
        if 22 <= sf < 60:
            draw_key_pill(draw, WIDTH // 2, active_y + 110, "Tab", "Accept Ghost Suggestion")
            
        # Command execution logs (after tab press)
        if sf >= 54:
            out_f = sf - 54
            lines = [
                ("vite v7.3.6 building for production...", (100, 116, 139), 0, None),
                ("main process       bundled in 94 ms", (126, 231, 135), 6, "check"),
                ("preload script     bundled in 32 ms", (126, 231, 135), 12, "check"),
                ("renderer assets    bundled in 210 ms", (126, 231, 135), 18, "check"),
                ("-> Output: dist/Bitig-Portable-1.0.4.exe [READY]", (56, 189, 248), 24, None)
            ]
            
            for l_idx, (l_text, l_col, show_at, l_icon) in enumerate(lines):
                if out_f >= show_at:
                    ly = active_y + 54 + l_idx * 40
                    if l_icon == "check":
                        draw_check(draw, tx0 + 24, ly + 12, 16, (126, 231, 135, 255))
                        draw.text((tx0 + 40, ly), l_text, fill=(*l_col, 255), font=font_term_sm)
                    else:
                        draw.text((tx0 + 12, ly), l_text, fill=(*l_col, 255), font=font_term_sm)
                        
        # Bottom feature card
        info_y0 = term_box[3] - 150
        draw.rounded_rectangle([tx0, info_y0, term_box[2] - 36, term_box[3] - 36], radius=12, fill=(16, 20, 28, 240), outline=(56, 189, 248, 120), width=1)
        draw.text((tx0 + 20, info_y0 + 30), "Context Aware: Reads package.json scripts, git history, command frecency & path arguments", fill=(210, 225, 245, 255), font=font_ui_bold)
        draw.text((tx0 + 20, info_y0 + 64), "Zero Latency · Sub-millisecond prefix extension · Tab / Right Arrow / Word traversal", fill=(139, 147, 167, 255), font=font_subtitle)

    # =========================================================================
    # SCENE 3: SECRET SHIELD & LIVE PORT SNIFFER (Frames 165 - 255 / 5.5s - 8.5s)
    # =========================================================================
    elif f < 255:
        sf = f - 165
        draw_top_banner(draw, "SECRET SHIELD & LIVE PORT SNIFFER", icon_type="lock")
        
        term_box = [190, 110, WIDTH - 190, 960]
        draw_terminal_window(draw, term_box)
        
        tx0 = term_box[0] + 36
        ty0 = term_box[1] + 70
        
        # Section A: Secret Shield
        cmd1 = draw_prompt(draw, tx0, ty0, user="samet", folder="bitig", branch="main")
        draw.text((cmd1, ty0 + 2), "echo $env:STRIPE_SECRET_KEY", fill=(240, 246, 252, 255), font=font_term)
        
        if sf >= 8:
            draw.text((tx0 + 12, ty0 + 42), "sk_live_********************************", fill=(245, 158, 11, 255), font=font_term)
            
            # Shield Lock Badge
            badge_x = tx0 + 580
            badge_y = ty0 + 34
            draw.rounded_rectangle([badge_x, badge_y, badge_x + 300, badge_y + 38], radius=10, fill=(245, 158, 11, 35), outline=(245, 158, 11, 220), width=1)
            draw_lock(draw, badge_x + 22, badge_y + 19, 16, (251, 191, 36, 255))
            draw.text((badge_x + 42, badge_y + 19), "Masked by Secret Shield", fill=(251, 191, 36, 255), font=font_ui_sm_bold, anchor="lm")
            
        # Section B: Port Sniffer
        if sf >= 28:
            py0 = ty0 + 120
            cmd2 = draw_prompt(draw, tx0, py0, user="samet", folder="bitig", branch="main")
            draw.text((cmd2, py0 + 2), "npm run dev", fill=(240, 246, 252, 255), font=font_term)
            
            draw.text((tx0 + 12, py0 + 42), "-> Local:   http://localhost:5173/", fill=(56, 189, 248, 255), font=font_term_sm)
            draw.text((tx0 + 12, py0 + 76), "-> Network: http://192.168.1.45:5173/", fill=(100, 116, 139, 255), font=font_term_sm)
            
            badge_x0 = tx0 + 480
            badge_y0 = py0 + 34
            badge_x1 = badge_x0 + 200
            badge_y1 = badge_y0 + 38
            
            ripple = (sf * 2) % 30
            draw.rounded_rectangle([badge_x0 - ripple//2, badge_y0 - ripple//2, badge_x1 + ripple//2, badge_y1 + ripple//2], radius=12, outline=(34, 197, 94, int(180 * (1 - ripple/30))), width=1)
            
            draw.rounded_rectangle([badge_x0, badge_y0, badge_x1, badge_y1], radius=10, fill=(34, 197, 94, 45), outline=(34, 197, 94, 240), width=2)
            draw.text(((badge_x0 + badge_x1)//2, (badge_y0 + badge_y1)//2), ":5173 OPEN [Click]", fill=(126, 231, 135, 255), font=font_ui_sm_bold, anchor="mm")
            
            # Cursor click
            if sf >= 48:
                mx = badge_x0 + 100 + int(math.sin(sf * 0.2) * 4)
                my = badge_y0 + 18 + int(math.cos(sf * 0.2) * 3)
                draw.polygon([(mx, my), (mx, my + 18), (mx + 5, my + 14), (mx + 12, my + 16), (mx + 15, my + 13), (mx + 8, my + 10), (mx + 13, my + 8)], fill=(255, 255, 255, 255), outline=(0, 0, 0, 200))
                
        # Status Card
        card_y0 = term_box[3] - 150
        draw.rounded_rectangle([tx0, card_y0, term_box[2] - 36, term_box[3] - 36], radius=12, fill=(16, 20, 28, 240), outline=(245, 158, 11, 120), width=1)
        draw.text((tx0 + 20, card_y0 + 30), "Automatic Regex Guard: Masks AWS, Stripe, GitHub, OpenAI keys in real-time stream", fill=(251, 191, 36, 255), font=font_ui_bold)
        draw.text((tx0 + 20, card_y0 + 64), "Live Port Sniffer: Detects any listening localhost port and binds 1-click browser launch", fill=(139, 147, 167, 255), font=font_subtitle)

    # =========================================================================
    # SCENE 4: BILGE AI & BETIK RUNBOOKS (Frames 255 - 345 / 8.5s - 11.5s)
    # =========================================================================
    elif f < 345:
        sf = f - 255
        draw_top_banner(draw, "BILGE AI (OLLAMA / BYOK) & BETIK RUNBOOKS", icon_type="ai")
        
        term_box = [190, 110, WIDTH - 190, 960]
        draw_terminal_window(draw, term_box)
        
        # Populated background
        tx0 = term_box[0] + 36
        ty0 = term_box[1] + 70
        cmd_bg = draw_prompt(draw, tx0, ty0, user="samet", folder="bitig", branch="main", opacity=100)
        draw.text((cmd_bg, ty0 + 2), "git push origin main", fill=(125, 211, 252, 100), font=font_term)
        draw.text((tx0 + 12, ty0 + 36), "! [rejected] main -> main (fetch first)", fill=(244, 112, 103, 100), font=font_term_sm)
        draw.text((tx0 + 12, ty0 + 68), "error: failed to push some refs to 'github.com/sametgurtuna/bitig'", fill=(139, 147, 167, 80), font=font_term_sm)
        
        # Sub-part A: Bilge AI Modal (frames 0 - 45 of scene)
        if sf < 45:
            e_modal = ease_out_back(min(1.0, sf / 15.0))
            draw_key_pill(draw, WIDTH // 2, term_box[1] + 32, "Ctrl + I", "Bilge AI Assistant")
            
            mw = 920
            mh = 440
            mx0 = (WIDTH - mw) // 2
            my0 = int(220 + (1.0 - e_modal) * -120)
            mx1 = mx0 + mw
            my1 = my0 + mh
            
            draw_rounded_rect_shadow(draw, [mx0, my0, mx1, my1], radius=16, fill=(18, 22, 32, 250), border_color=(168, 85, 247, 200), border_width=2, shadow_blur=24)
            
            # Modal Header
            draw_sparkle(draw, mx0 + 32, my0 + 34, 20, (210, 168, 255, 255))
            draw.text((mx0 + 50, my0 + 34), "Bitig Bilge AI", fill=(210, 168, 255, 255), font=font_ui_bold, anchor="lm")
            
            draw.rounded_rectangle([mx0 + 190, my0 + 18, mx0 + 390, my0 + 50], radius=8, fill=(34, 197, 94, 30), outline=(34, 197, 94, 180), width=1)
            draw.text((mx0 + 290, my0 + 34), "ollama · llama3 · local", fill=(126, 231, 135, 255), font=font_ui_sm_bold, anchor="mm")
            
            # Query Box
            draw.text((mx0 + 30, my0 + 80), "USER QUERY", fill=(100, 116, 139, 255), font=font_ui_sm_bold)
            draw.rounded_rectangle([mx0 + 30, my0 + 94, mx1 - 30, my0 + 144], radius=8, fill=(11, 14, 20, 255), outline=(168, 85, 247, 160), width=1)
            draw.text((mx0 + 44, my0 + 119), "undo my last git commit but keep staged changes", fill=(240, 246, 252, 255), font=font_term_sm, anchor="lm")
            
            # Response Box
            draw.text((mx0 + 30, my0 + 172), "SUGGESTED COMMAND", fill=(100, 116, 139, 255), font=font_ui_sm_bold)
            draw.rounded_rectangle([mx0 + 30, my0 + 186, mx1 - 30, my0 + 252], radius=8, fill=(11, 14, 20, 255), outline=(34, 197, 94, 180), width=2)
            draw.text((mx0 + 44, my0 + 219), "$ git reset --soft HEAD~1", fill=(126, 231, 135, 255), font=font_term, anchor="lm")
            
            # Explanation
            draw.text((mx0 + 30, my0 + 280), "WHY:", fill=(100, 116, 139, 255), font=font_ui_sm_bold)
            draw.text((mx0 + 78, my0 + 280), "--soft moves branch pointer back 1 commit without touching index files.", fill=(203, 213, 225, 255), font=font_ui_sm)
            
            draw.line([(mx0, my1 - 56), (mx1, my1 - 56)], fill=(34, 40, 54, 255), width=1)
            draw.rounded_rectangle([mx0 + 30, my1 - 42, mx0 + 104, my1 - 14], radius=6, fill=(28, 34, 46, 255))
            draw.text((mx0 + 67, my1 - 28), "Enter", fill=(240, 246, 252, 255), font=font_ui_sm_bold, anchor="mm")
            draw.text((mx0 + 120, my1 - 28), "Insert into terminal", fill=(148, 163, 184, 255), font=font_ui_sm, anchor="lm")
            draw.text((mx1 - 30, my1 - 28), "100% Private · Zero Cloud Keys Sent", fill=(126, 231, 135, 255), font=font_ui_sm_bold, anchor="rm")
            
        # Sub-part B: Betik Runbooks (frames 45 - 90 of scene)
        else:
            bf = sf - 45
            e_modal = ease_out_back(min(1.0, bf / 15.0))
            draw_key_pill(draw, WIDTH // 2, term_box[1] + 32, "Ctrl + Shift + B", "Betik Parametric Runbooks")
            
            mw = 920
            mh = 460
            mx0 = (WIDTH - mw) // 2
            my0 = int(220 + (1.0 - e_modal) * -120)
            mx1 = mx0 + mw
            my1 = my0 + mh
            
            draw_rounded_rect_shadow(draw, [mx0, my0, mx1, my1], radius=16, fill=(18, 22, 32, 250), border_color=(56, 189, 248, 200), border_width=2, shadow_blur=24)
            
            draw_arrow(draw, mx0 + 32, my0 + 34, 14, (56, 189, 248, 255))
            draw.text((mx0 + 50, my0 + 34), "Bitig Betik Runbooks", fill=(56, 189, 248, 255), font=font_ui_bold, anchor="lm")
            draw.text((mx0 + 240, my0 + 34), "Deploy Release Workflow", fill=(203, 213, 225, 255), font=font_subtitle, anchor="lm")
            
            fields = [
                ("{{environment}}", "production"),
                ("{{release_tag}}", "v1.0.4"),
                ("{{confirm}}", "true (run tests first)")
            ]
            
            for f_idx, (var_name, val_str) in enumerate(fields):
                fy0 = my0 + 72 + f_idx * 60
                draw.text((mx0 + 30, fy0 + 15), var_name, fill=(210, 168, 255, 255), font=font_term_sm, anchor="lm")
                draw.rounded_rectangle([mx0 + 230, fy0, mx1 - 30, fy0 + 40], radius=8, fill=(11, 14, 20, 255), outline=(56, 189, 248, 120), width=1)
                draw.text((mx0 + 248, fy0 + 20), val_str, fill=(240, 246, 252, 255), font=font_term_sm, anchor="lm")
                
            prev_y0 = my0 + 268
            draw.text((mx0 + 30, prev_y0), "LIVE COMMAND PREVIEW", fill=(100, 116, 139, 255), font=font_ui_sm_bold)
            draw.rounded_rectangle([mx0 + 30, prev_y0 + 16, mx1 - 30, prev_y0 + 68], radius=8, fill=(11, 14, 20, 255), outline=(34, 197, 94, 180), width=2)
            draw.text((mx0 + 44, prev_y0 + 42), "$ ./deploy.sh --env production --tag v1.0.4 --confirm", fill=(126, 231, 135, 255), font=font_term_sm, anchor="lm")
            
            draw.line([(mx0, my1 - 56), (mx1, my1 - 56)], fill=(34, 40, 54, 255), width=1)
            draw.text((mx0 + 30, my1 - 28), "Saved in local JSON · Shareable with team · Zero cloud dependency", fill=(148, 163, 184, 255), font=font_ui_sm, anchor="lm")

    # =========================================================================
    # SCENE 5: SPLIT PANES & QUAKE HUD (Frames 345 - 405 / 11.5s - 13.5s)
    # =========================================================================
    elif f < 405:
        sf = f - 345
        draw_top_banner(draw, "MULTI-PANE PRODUCTIVITY & QUAKE HUD", icon_type="panes")
        
        term_box = [190, 110, WIDTH - 190, 960]
        draw_terminal_window(draw, term_box)
        
        grid_x0 = term_box[0] + 14
        grid_y0 = term_box[1] + 50
        grid_x1 = term_box[2] - 14
        grid_y1 = term_box[3] - 38
        
        mid_x = (grid_x0 + grid_x1) // 2
        mid_y = (grid_y0 + grid_y1) // 2
        
        draw.line([(mid_x, grid_y0), (mid_x, grid_y1)], fill=(56, 189, 248, 180), width=2)
        draw.line([(grid_x0, mid_y), (grid_x1, mid_y)], fill=(56, 189, 248, 180), width=2)
        
        # Pane 1: Top-Left (Vite Server)
        p1_x, p1_y = grid_x0 + 14, grid_y0 + 14
        draw.text((p1_x, p1_y), "PS C:\\dev\\bitig> npm run dev", fill=(125, 211, 252, 255), font=font_term_sm)
        draw.text((p1_x, p1_y + 30), "vite v7.3.6 dev server running", fill=(100, 116, 139, 255), font=font_term_xs)
        draw.text((p1_x, p1_y + 54), "-> Local: http://localhost:5173/", fill=(126, 231, 135, 255), font=font_term_xs)
        draw.text((p1_x, p1_y + 78), "[OK] 14 modules transformed", fill=(56, 189, 248, 255), font=font_term_xs)
        
        # Pane 2: Top-Right (Git Status & Branches)
        p2_x, p2_y = mid_x + 14, grid_y0 + 14
        draw.text((p2_x, p2_y), "PS C:\\dev\\bitig> git status", fill=(125, 211, 252, 255), font=font_term_sm)
        draw.text((p2_x, p2_y + 30), "On branch main (up to date)", fill=(126, 231, 135, 255), font=font_term_xs)
        draw.text((p2_x, p2_y + 54), "M src/renderer/autocomplete.ts", fill=(245, 158, 11, 255), font=font_term_xs)
        draw.text((p2_x, p2_y + 78), "M src/main/ports.ts", fill=(245, 158, 11, 255), font=font_term_xs)
        
        # Pane 3: Bottom-Left (Docker Logs)
        p3_x, p3_y = grid_x0 + 14, mid_y + 14
        draw.text((p3_x, p3_y), "PS C:\\dev\\bitig> docker compose up", fill=(125, 211, 252, 255), font=font_term_sm)
        draw.text((p3_x, p3_y + 30), "[+] Running 3/3", fill=(56, 189, 248, 255), font=font_term_xs)
        draw_check(draw, p3_x + 8, p3_y + 60, 12, (126, 231, 135, 255))
        draw.text((p3_x + 20, p3_y + 54), "Container postgres-db  Created", fill=(126, 231, 135, 255), font=font_term_xs)
        draw_check(draw, p3_x + 8, p3_y + 84, 12, (126, 231, 135, 255))
        draw.text((p3_x + 20, p3_y + 78), "Container redis-cache  Created", fill=(126, 231, 135, 255), font=font_term_xs)
        
        # Pane 4: Bottom-Right (Cockpit System HUD)
        p4_x, p4_y = mid_x + 14, mid_y + 14
        draw_lightning(draw, p4_x + 8, p4_y + 8, 14, (210, 168, 255, 255))
        draw.text((p4_x + 22, p4_y), "BITIG COCKPIT SURFACE", fill=(210, 168, 255, 255), font=font_term_sm)
        draw.text((p4_x, p4_y + 30), "CPU: 4.2%  ·  RAM: 1.8 GB  ·  Panes: 4", fill=(203, 213, 225, 255), font=font_term_xs)
        
        draw.rounded_rectangle([p4_x, p4_y + 58, p4_x + 110, p4_y + 84], radius=6, fill=(34, 197, 94, 255))
        draw.text((p4_x + 55, p4_y + 71), ":5173 (Vite)", fill=(10, 15, 24, 255), font=font_ui_sm_bold, anchor="mm")
        draw.rounded_rectangle([p4_x + 120, p4_y + 58, p4_x + 236, p4_y + 84], radius=6, fill=(56, 189, 248, 255))
        draw.text((p4_x + 178, p4_y + 71), ":5432 (PgSQL)", fill=(10, 15, 24, 255), font=font_ui_sm_bold, anchor="mm")
        draw.rounded_rectangle([p4_x + 246, p4_y + 58, p4_x + 360, p4_y + 84], radius=6, fill=(168, 85, 247, 255))
        draw.text((p4_x + 303, p4_y + 71), ":6379 (Redis)", fill=(10, 15, 24, 255), font=font_ui_sm_bold, anchor="mm")
        
        draw_key_pill(draw, WIDTH // 2, term_box[3] - 76, "Win + ~", "Quake Dropdown HUD")

    # =========================================================================
    # SCENE 6: OUTRO & CALL TO ACTION (Frames 405 - 450 / 13.5s - 15.0s)
    # =========================================================================
    else:
        sf = f - 405
        e_out = ease_out_back(min(1.0, sf / 18.0))
        
        # Pedestal terminal in background
        term_box = [200, 440, WIDTH - 200, 1020]
        draw_terminal_window(draw, term_box, opacity=60)
        
        title_y = int(140 + (1.0 - e_out) * -70)
        draw.text((WIDTH // 2, title_y), "B I T I G", fill=(56, 189, 248, 255), font=font_brand, anchor="mm")
        draw.text((WIDTH // 2, title_y + 68), "The Modern, Keyboard-First Windows Terminal", fill=(240, 246, 252, 255), font=font_title, anchor="mm")
        draw.text((WIDTH // 2, title_y + 120), "Fast. Private. Hackable. Built for Developers.", fill=(148, 163, 184, 255), font=font_subtitle, anchor="mm")
        
        # CTA Cards
        card_w = 440
        card_h = 150
        card_y = title_y + 180
        
        # Card 1: GitHub Star
        c1_x0 = WIDTH // 2 - card_w - 24
        c1_x1 = c1_x0 + card_w
        draw_rounded_rect_shadow(draw, [c1_x0, card_y, c1_x1, card_y + card_h], radius=14, fill=(16, 20, 28, 245), border_color=(251, 191, 36, 220), border_width=2)
        draw_star(draw, c1_x0 + 120, card_y + 36, 22, (251, 191, 36, 255))
        draw.text((c1_x0 + 140, card_y + 36), "STAR ON GITHUB", fill=(251, 191, 36, 255), font=font_badge, anchor="lm")
        draw.text((c1_x0 + card_w//2, card_y + 82), "github.com/sametgurtuna/bitig", fill=(240, 246, 252, 255), font=font_ui_bold, anchor="mm")
        draw.text((c1_x0 + card_w//2, card_y + 114), "Open Source · MIT License", fill=(148, 163, 184, 255), font=font_ui_sm, anchor="mm")
        
        # Card 2: Install Command
        c2_x0 = WIDTH // 2 + 24
        c2_x1 = c2_x0 + card_w
        draw_rounded_rect_shadow(draw, [c2_x0, card_y, c2_x1, card_y + card_h], radius=14, fill=(16, 20, 28, 245), border_color=(56, 189, 248, 220), border_width=2)
        draw_lightning(draw, c2_x0 + 104, card_y + 36, 22, (56, 189, 248, 255))
        draw.text((c2_x0 + 124, card_y + 36), "INSTALL VIA WINGET", fill=(56, 189, 248, 255), font=font_badge, anchor="lm")
        draw.text((c2_x0 + card_w//2, card_y + 82), "winget install bitig", fill=(126, 231, 135, 255), font=font_term, anchor="mm")
        draw.text((c2_x0 + card_w//2, card_y + 114), "or download portable .exe", fill=(148, 163, 184, 255), font=font_ui_sm, anchor="mm")
        
        # Bottom Pill
        pill_w = 460
        pill_h = 52
        px0 = (WIDTH - pill_w) // 2
        py0 = HEIGHT - 170
        draw.rounded_rectangle([px0, py0, px0 + pill_w, py0 + pill_h], radius=16, fill=(168, 85, 247, 30), outline=(192, 132, 252, 180), width=2)
        draw_sparkle(draw, px0 + 40, py0 + 26, 18, (240, 171, 252, 255))
        draw.text((px0 + 64, py0 + 26), "Try Bitig Today · 100% Free", fill=(240, 171, 252, 255), font=font_banner, anchor="lm")

    # Global Progress Bar at bottom
    prog = (f + 1) / float(TOTAL_FRAMES)
    bar_h = 10
    draw.rectangle([0, HEIGHT - bar_h, WIDTH, HEIGHT], fill=(12, 16, 24, 255))
    draw.rectangle([0, HEIGHT - bar_h, int(WIDTH * prog), HEIGHT], fill=(56, 189, 248, 255))
    tip_x = int(WIDTH * prog)
    draw.rectangle([max(0, tip_x - 6), HEIGHT - bar_h - 2, tip_x, HEIGHT], fill=(240, 246, 252, 255))

    return img


def generate_all():
    out_dir = "dist/marketing"
    os.makedirs(out_dir, exist_ok=True)
    
    mp4_1080p = os.path.join(out_dir, "bitig-demo-15s.mp4")
    mp4_720p = os.path.join(out_dir, "bitig-demo-720p.mp4")
    mp4_square = os.path.join(out_dir, "bitig-demo-square.mp4")
    gif_out = os.path.join(out_dir, "bitig-demo-15s.gif")
    
    print(f"🎬 Starting AAA 1080p render: {TOTAL_FRAMES} frames @ {FPS} FPS...")
    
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
        "-crf", "16",
        mp4_1080p
    ]
    
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    
    for f in range(TOTAL_FRAMES):
        if f % 30 == 0:
            print(f"  Rendering frame {f}/{TOTAL_FRAMES} ({(f/TOTAL_FRAMES)*100:.0f}%)...")
        frame_img = render_frame(f)
        proc.stdin.write(frame_img.tobytes())
        
    proc.stdin.close()
    proc.wait()
    print(f"✅ Master 1080p MP4 generated: {mp4_1080p} (Exit code {proc.returncode})")
    
    print("🎬 Generating 720p Web MP4...")
    subprocess.run([
        "ffmpeg", "-y",
        "-i", mp4_1080p,
        "-vf", "scale=1280:720:flags=lanczos",
        "-c:v", "libx264",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        mp4_720p
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ 720p MP4 generated: {mp4_720p}")
    
    print("🎬 Generating 1080x1080 Square MP4...")
    subprocess.run([
        "ffmpeg", "-y",
        "-i", mp4_1080p,
        "-vf", "crop=1080:1080:(in_w-1080)/2:0",
        "-c:v", "libx264",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        mp4_square
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ Square MP4 generated: {mp4_square}")
    
    print("🎬 Generating ultra-crisp animated GIF...")
    subprocess.run([
        "ffmpeg", "-y",
        "-i", mp4_1080p,
        "-vf", "fps=20,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128:reserve_transparent=0[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
        gif_out
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"✅ Animated GIF generated: {gif_out}")
    
    for path in [mp4_1080p, mp4_720p, mp4_square, gif_out]:
        if os.path.exists(path):
            size_mb = os.path.getsize(path) / (1024 * 1024)
            print(f"📦 {path}: {size_mb:.2f} MB")

if __name__ == "__main__":
    generate_all()
