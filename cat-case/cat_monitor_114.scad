// ============================================================================
// 버터옐로 고양이 귀 미니 모니터 케이스 v1.2 (Horizontal L-Layout · 버니어 실측 반영!)
// 1.14"(RGB) 135x240 IPS (31.7 x 28.1 / M2) + ESP32-C3 SuperMini 가로 수납
// 업데이트: 2026-12-30 (디지털 버니어 실측: m2_dx=26.1 / boot_x=-2.6 / boot_from_back=9.0)
//
// [핵심 좌표 기준 — 정면에서 화면을 바라볼 때]
//   X: 왼쪽(-) ~ 오른쪽(+)
//   Y: 앞면 화면(-) ~ 뒷면 USB-C(+)
//   Z: 바닥(-) ~ 천장/고양이 귀(+)
//
// 실물 사진 확인 결과 (USB-C가 뒷벽 +Y 방향, 칩/버튼이 하늘 +Z 방향일 때):
//   - BOOT 버튼: 왼쪽 (X ≈ -3.0 mm)  ← 긴 버튼 캡이 여기를 수직으로 누름!
//   - RST  버튼: 오른쪽 (X ≈ +3.0 mm) ← 실수로 안 눌리게 비워 둠
// ============================================================================

// ---------- [선택] 출력 파트 ----------
// "assembly" | "front" | "back" | "button" | "stand"
part = "assembly";

// ---------- [1] 실측 보정값 (mm) ----------
pcb_w           = 31.7;   // 파란 1.14" IPS 기판 가로 (상민님 실측)
pcb_h           = 28.1;   // 파란 1.14" IPS 기판 세로 (상민님 실측)
lcd_view_w      = 25.0;   // 화면 창 가로
lcd_view_h      = 14.0;   // 화면 창 세로
lcd_offset_z    = -1.2;   // 상단 핀헤더 때문에 화면이 약간 아래

m2_hole_dx      = 26.1;   // [버니어 실측 완료!] M2 홀 중심 가로 간격
m2_hole_dy      = 23.0;   // [미실측·확인 권장] M2 홀 중심 세로 간격
m2_boss_id      = 1.75;   // M2 셀프태핑 나사 내경 (PLA)
m2_boss_od      = 4.6;

// ESP32-C3 SuperMini (가로 L자 눕힘)
c3_w            = 18.0;   // 가로 (핀열 폭)
c3_l            = 22.5;   // 앞뒤 길이 (USB-C 포함 약 23.8mm)
c3_t            = 1.6;    // 보드 두께
c3_z_board      = -8.5;   // 케이스 중심 대비 C3 바닥 높이 (하단 넉넉한 지지대 공간)
c3_back_gap     = 1.2;    // 뒷벽 안쪽면 ~ USB-C 끝단 여유

// 버튼 위치 (USB-C가 뒷벽 +Y 방향, 칩이 위 +Z 방향 기준)
boot_offset_x   = -2.6;   // [버니어 실측 완료!] 정면 기준 왼쪽 BOOT 버튼 편심! (RST는 +2.6)
boot_from_back  = 9.0;    // [버니어 실측 반영] USB-C 뒷면 끝~스위치 앞쪽 10.1mm 기준 중심 약 9.0mm

// ---------- [2] 외관 치수 (통통하고 귀여운 L자 비율) ----------
wall            = 2.6;
body_w          = 46.0;   // 가로
body_h          = 40.0;   // 세로 (귀 제외)
body_d          = 34.0;   // 앞뒤 깊이 (가로 L자 + USB-C 여유)
corner_r        = 8.5;

// 뒷면 USB-C 구멍 (c3_z_board + 보드 1.6 + USB-C 반높이 1.6)
usbc_w          = 9.8;
usbc_h          = 4.2;
usbc_z          = c3_z_board + c3_t + 1.6;

// 긴 버튼 캡 + 천장 가이드 튜브
btn_cap_d       = 6.4;    // 둥근 귀여운 버튼 캡 지름
btn_shaft_d     = 3.4;    // BOOT 누르는 수직 기둥 지름 (부드럽게 닿는 끝단)
btn_guide_od    = 7.2;    // 천장 안쪽 흔들림 방지 가이드 튜브 외경
btn_guide_id    = 3.8;    // 기둥 공차 (+0.2mm 편측)
btn_y           = body_d/2 - wall - c3_back_gap - boot_from_back;
btn_travel_top  = body_h/2;
btn_press_z     = c3_z_board + c3_t + 2.0; // SMD 택트 스위치 윗면 높이

$fn = 48;

// ---------- [모듈] 둥근 직육면체 ----------
module rounded_box(w, d, h, r) {
    hull() {
        for (x = [-w/2 + r, w/2 - r])
        for (y = [-d/2 + r, d/2 - r])
        for (z = [-h/2 + r, h/2 - r])
            translate([x, y, z]) sphere(r = r);
    }
}

module rounded_plate(w, h, t, r) {
    hull() {
        for (x = [-w/2 + r, w/2 - r])
        for (y = [-h/2 + r, h/2 - r])
            translate([x, y, 0]) cylinder(h = t, r = r, center = true);
    }
}

// ---------- [모듈] 고양이 귀 ----------
module cat_ear(mirror_x = 1) {
    scale([mirror_x, 1, 1]) {
        translate([12.8, -2.0, body_h/2 - 2.0]) {
            difference() {
                hull() {
                    translate([-4.0, 0, 0]) scale([1.0, 0.72, 1.0]) sphere(r = 5.2);
                    translate([ 4.2, 0, 0]) scale([1.0, 0.72, 1.0]) sphere(r = 4.6);
                    translate([ 1.2, 0, 8.8]) scale([0.9, 0.65, 1.0]) sphere(r = 3.2);
                }
                translate([0.5, -2.8, 3.0])
                    hull() {
                        translate([-2.0, 0, -1.0]) sphere(r = 2.2);
                        translate([ 2.0, 0, -1.0]) sphere(r = 1.9);
                        translate([ 0.5, 0,  3.2]) sphere(r = 1.2);
                    }
            }
        }
    }
}

// ---------- [1] 앞면 쉘 ----------
module front_shell() {
    difference() {
        union() {
            rounded_box(body_w, body_d, body_h, corner_r);
            cat_ear(1);
            cat_ear(-1);
        }
        // 내부 빈 공간
        translate([0, wall, 0])
            rounded_box(body_w - wall*2, body_d, body_h - wall*2, corner_r - wall);

        // 뒷면 분리 컷 (body_d/2 - 5.5 지점)
        translate([0, body_d/2 + 2.5, 0])
            cube([body_w + 10, body_d, body_h + 25], center = true);

        // 화면 창 (모따기)
        translate([0, -body_d/2, lcd_offset_z])
            rotate([90, 0, 0])
            hull() {
                rounded_plate(lcd_view_w + 1.8, lcd_view_h + 1.8, 1.0, 2.2);
                translate([0, 0, -wall - 2.0])
                    rounded_plate(lcd_view_w, lcd_view_h, 1.0, 1.8);
            }

        // 천장 BOOT 버튼 구멍 (정면 왼쪽 X = -3.0mm!)
        translate([boot_offset_x, btn_y, body_h/2])
            cylinder(h = 12, d = btn_cap_d + 0.5, center = true);
    }

    // [중요] 천장 안쪽 긴 버튼 가이드 튜브 (흔들림 방지 + BOOT 직선 타격)
    guide_len = (body_h/2 - wall) - (btn_press_z + 5.0);
    translate([boot_offset_x, btn_y, (body_h/2 - wall) - guide_len/2])
        difference() {
            cylinder(h = guide_len, d = btn_guide_od, center = true);
            cylinder(h = guide_len + 1.0, d = btn_guide_id, center = true);
        }

    // [중요] ESP32-C3 양옆 수평 지지대 레일 (버튼 누를 때 보드 휨 방지!)
    rail_len = c3_l - 2.0;
    rail_y   = body_d/2 - wall - c3_back_gap - c3_l/2;
    rail_h   = (c3_z_board) - (-body_h/2 + wall);
    for (sx = [-1, 1]) {
        translate([sx * (c3_w/2 - 1.2), rail_y, -body_h/2 + wall + rail_h/2])
            cube([2.4, rail_len, rail_h], center = true);
        // 옆 이탈 방지 턱
        translate([sx * (c3_w/2 + 0.9), rail_y, c3_z_board + 1.2])
            cube([1.6, rail_len, 2.4], center = true);
    }

    // 전면 M2 보스 4개
    for (sx = [-1, 1])
    for (sz = [-1, 1]) {
        translate([sx * m2_hole_dx/2, -body_d/2 + wall + 2.2, sz * m2_hole_dy/2])
            rotate([90, 0, 0])
            difference() {
                cylinder(h = 4.4, d = m2_boss_od, center = true);
                cylinder(h = 5.0, d = m2_boss_id, center = true);
            }
    }
}

// ---------- [2] 뒷면 뚜껑 (USB-C 수평 포트 + 방열) ----------
module back_cover() {
    difference() {
        union() {
            intersection() {
                rounded_box(body_w, body_d, body_h, corner_r);
                translate([0, body_d/2 + 2.5, 0])
                    cube([body_w + 10, body_d, body_h + 25], center = true);
            }
            // 끼움 립 (공차 0.25mm)
            translate([0, body_d/2 - 5.5, 0])
                difference() {
                    rounded_box(body_w - wall*2 - 0.5, 4.0, body_h - wall*2 - 0.5, corner_r - wall - 0.25);
                    rounded_box(body_w - wall*2 - 3.6, 6.0, body_h - wall*2 - 3.6, corner_r - wall - 1.5);
                }
        }
        // 정뒤쪽 USB-C 수평 구멍
        translate([0, body_d/2, usbc_z])
            rotate([90, 0, 0])
            hull() {
                translate([-(usbc_w/2 - usbc_h/2), 0, 0]) cylinder(h = 14, d = usbc_h, center = true);
                translate([ (usbc_w/2 - usbc_h/2), 0, 0]) cylinder(h = 14, d = usbc_h, center = true);
            }
        // 방열 슬릿 3줄
        for (i = [-1, 0, 1]) {
            translate([0, body_d/2, 6.0 + i * 3.8])
                rotate([90, 0, 0])
                hull() {
                    translate([-6, 0, 0]) cylinder(h = 10, d = 1.6, center = true);
                    translate([ 6, 0, 0]) cylinder(h = 10, d = 1.6, center = true);
                }
        }
    }
}

// ---------- [3] 긴 수직 BOOT 버튼 캡 ----------
module boot_plunger() {
    plunger_len = (body_h/2 + 1.8) - btn_press_z;
    union() {
        // 윗면 둥근 버튼 캡 (고양이 귀 사이)
        translate([0, 0, plunger_len/2 - 1.2])
            cylinder(h = 2.6, d = btn_cap_d, center = true);
        translate([0, 0, plunger_len/2 - 0.1])
            scale([1, 1, 0.35]) sphere(d = btn_cap_d);
        // 빠짐 방지 플랜지 (내부 천장 걸림)
        translate([0, 0, plunger_len/2 - 5.2])
            cylinder(h = 1.2, d = btn_cap_d + 1.8, center = true);
        // BOOT까지 내려가는 긴 수직 기둥
        cylinder(h = plunger_len, d = btn_shaft_d, center = true);
    }
}

// ---------- [4] 받침 스탠드 ----------
module desk_stand() {
    translate([0, 0, -body_h/2 - 3.5])
        difference() {
            rounded_box(body_w + 2, body_d + 4, 9.0, 3.2);
            translate([0, -1.0, 4.0])
                rotate([10, 0, 0])
                rounded_box(body_w - 6.0, body_d - 4.0, 6.5, 4.0);
        }
}

// ---------- 출력 선택 ----------
if (part == "assembly") {
    color("#F8E19A") front_shell();
    color("#F3D37A") back_cover();
    color("#FFF7D9")
        translate([boot_offset_x, btn_y, (body_h/2 + 1.8 + btn_press_z)/2])
        boot_plunger();
    color("#EBCB70") desk_stand();
} else if (part == "front") {
    rotate([-90, 0, 0]) front_shell();
} else if (part == "back") {
    rotate([90, 0, 0]) back_cover();
} else if (part == "button") {
    boot_plunger();
} else if (part == "stand") {
    desk_stand();
}
