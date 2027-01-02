// ─────────────────────────────────────────────────────────────
// 사이버 아레나 · data.js — 모든 밸런스 수치의 단일 소스
// ─────────────────────────────────────────────────────────────

export const CFG = {
  MAP_HALF: 100,            // 200×200m 맵 (x,z ∈ [-100,100])
  PLAYER_RADIUS: 0.42,
  BOT_RADIUS: 0.45,
  BOT_COUNT: 12,
  TPS: { pivotY: 1.4, right: 0.6, back: 3.2, fov: 50 },
  FPS: { eyeY: 1.35, eyeYcrouch: 0.9, fov: 40, scopeFov: 14 },
  VIEW_SWITCH_T: 0.18,
  SCOPE_SWITCH_T: 0.25,
  SENS_DEG_PER_PX: 0.25,
  SENS_ADS: 0.6,
  SENS_SCOPE: 0.3,
  PITCH_LIMIT: 70,
  WALK_SPEED: 4.6,
  CROUCH_SPEED: 2.6,
  ADS_SPEED: 3.1,
  JUMP_V: 5.4,
  GRAVITY: 15,
  AUTO_LOOT_R: 1.5,
  AUTO_LOOT_INTERVAL: 0.15,
  SWAP_RANGE: 2.4,
  IGNORE_PICKUP_T: 3.0,
  AMMO_CAPS: { cell: 240, sniper: 40 },
  GRENADE_MAX: 2,
  GRENADE: { radius: 6, dmg: 30, fuse: 2.5, throwSpeed: 17 },
  SUPPLY: { first: 45, times: [120, 240], fallTime: 20, startY: 58, smokeTime: 90 },
  HARD_CAP: 480,            // 8:00 하드 캡 → 남은 봇 돌진
  FIRST_SAFE_TIME: 20,      // 첫 20초 봇이 플레이어 선제 공격 안 함
  SPAWN: { x: 0, z: 24 },   // 헬기장
  BOT_MIN_SPAWN_DIST: 25,
  // 적응형 난이도 (준영이 초4 기준)
  BOT_ACC_20: 0.35,
  BOT_ACC_50: 0.15,
  BOT_DMG_TO_PLAYER: 0.4,
  BOT_MAX_ATTACKERS: 2,
  BOT_HITBOX_MULT: 1.2,
  BOT_REACT: 0.9,
  BOT_BURST: 4,
  BOT_VISION_DEG: 110,
  BOT_VISION_M: 55,
  // 조준 보정
  AIM_FRICTION_DEG: 4,
  AIM_FRICTION_MULT: 0.55,
  AIM_FRICTION_M: 50,
  AIM_MAGNET_DEG: 6,
  AIM_MAGNET_DEG_PER_S: 25,
  AIM_CORR_AR: 2.0,
  AIM_CORR_SNIPER: 0.8,
  // 승리 목표 생존자 곡선 (플레이어 포함 13명 기준) [초, 인원]
  CURVE: [[0, 13], [90, 11], [180, 8], [270, 5], [360, 3]],
  STORAGE_KEY: 'cyberArena.v1',
};

// 무기 4종 — dmg·초당 발사·탄창·감쇠/최대 거리·집탄(허리/ADS)·재장전
export const WEAPONS = {
  ar: {
    id: 'ar', name: '에너지 라이플', short: 'AR', icon: '▬',
    dmg: 14, rate: 8, mag: 30, falloff: 50, maxRange: 120,
    spreadHip: 2.5, spreadAds: 0.8, reload: 2.0, pellets: 1,
    ammo: 'cell', auto: true, scope: false, color: 0x35d6ff, accent: 0xff8a2a,
    corr: 2.0, kick: 0.5, sound: 'ar',
  },
  smg: {
    id: 'smg', name: '고속 블래스터', short: 'SMG', icon: '▭',
    dmg: 10, rate: 12, mag: 35, falloff: 25, maxRange: 60,
    spreadHip: 3.5, spreadAds: 1.8, reload: 1.6, pellets: 1,
    ammo: 'cell', auto: true, scope: false, color: 0xbf5cff, accent: 0x35d6ff,
    corr: 2.0, kick: 0.35, sound: 'smg',
  },
  shotgun: {
    id: 'shotgun', name: '스캐터 펄스', short: '샷건', icon: '▮',
    dmg: 9, rate: 1.2, mag: 5, falloff: 12, maxRange: 25,
    spreadHip: 5.0, spreadAds: 4.0, reload: 2.6, pellets: 8,
    ammo: 'cell', auto: true, scope: false, color: 0xffb02e, accent: 0xff5d5d,
    corr: 2.0, kick: 2.2, sound: 'shotgun',
  },
  sniper: {
    id: 'sniper', name: '레일 스나이퍼', short: '저격', icon: '⌖',
    dmg: 80, rate: 0.8, mag: 5, falloff: null, maxRange: 200,
    spreadHip: 6.0, spreadAds: 0.1, reload: 2.8, pellets: 1,
    ammo: 'sniper', auto: false, scope: true, color: 0xffe14d, accent: 0x35d6ff,
    corr: 0.8, kick: 3.0, sound: 'sniper',
  },
};

// 방어구 Lv1~3 — 조끼=실드(먼저 소모), 헬멧=전체 피해 경감, 백팩=회복 한도 배율
export const ARMOR = {
  1: { lv: 1, shield: 30, helmet: 0.05, backpack: 1.0, mark: '●', color: 0xeef4ff, css: '#eef4ff', name: 'Lv.1' },
  2: { lv: 2, shield: 55, helmet: 0.10, backpack: 1.5, mark: '◆', color: 0x4aa8ff, css: '#4aa8ff', name: 'Lv.2' },
  3: { lv: 3, shield: 80, helmet: 0.15, backpack: 2.0, mark: '★', color: 0xffd23f, css: '#ffd23f', name: 'Lv.3' },
};

// 회복 3종
export const HEALS = {
  bandage: { id: 'bandage', name: '붕대', time: 2.0, base: 5, hp: 20, cap: 75, css: '#7dffb0', color: 0x5dff9a },
  medkit: { id: 'medkit', name: '구급상자', time: 5.0, base: 2, full: true, css: '#ff7d9c', color: 0xff5d8a },
  drink: { id: 'drink', name: '에너지 드링크', time: 3.0, base: 2, regen: 2, regenTime: 15, speed: 1.1, css: '#4de1ff', color: 0x3fd9ff },
};

export const ITEM_COLORS = {
  weapon: 0xff9a3c, ammo: 0xffe14d, heal: 0x5dff9a, armor: 0x4aa8ff, grenade: 0xff5d5d, supply: 0xff4b6e,
};

// 자기장 5페이즈 — 반경 100 → 72 → 48 → 28 → 14 → 6m, 종료 2:00/3:35/4:55/6:00/7:00
export const ZONE_PHASES = [
  { wait: 75, shrink: 45, r0: 100, r1: 72, dps: 1 },
  { wait: 55, shrink: 40, r0: 72, r1: 48, dps: 2 },
  { wait: 45, shrink: 35, r0: 48, r1: 28, dps: 4 },
  { wait: 35, shrink: 30, r0: 28, r1: 14, dps: 7 },
  { wait: 30, shrink: 30, r0: 14, r1: 6, dps: 12 },
];
export const ZONE_FINAL_DPS = 12;
export const ZONE_HEIGHT = 26;

export const BOT_NAMES = [
  '로봇 알파', '로봇 베타', '로봇 감마', '로봇 델타', '로봇 엡실론', '로봇 제타',
  '로봇 에타', '로봇 세타', '로봇 이오타', '로봇 카파', '로봇 람다', '로봇 오메가',
];
export const BOT_COLORS = [
  0x35d6ff, 0xff6ad5, 0x9dff4d, 0xffb13b, 0xb47dff, 0x4dffd6,
  0xff7b6b, 0x6b9bff, 0xffe14d, 0xff5da8, 0x5dff8a, 0xd06bff,
];

export const PLAYER_NAME = '준영';
export const GAME_TITLE = '사이버 아레나';
export const GAME_SUBTITLE = 'CYBER ARENA';
