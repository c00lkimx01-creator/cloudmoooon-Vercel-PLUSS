/*!
 * cm-config.js — ユーザー設定の読み込み（hd60.js より先に読み込む）
 *
 * localStorage("cm_user_settings") に保存されたユーザー設定を読み、
 * window.CM_HD_CONFIG / window.CM_FIT_CONFIG / window.CM_UI_MODE を組み立てる。
 */
(function () {
  "use strict";

  var KEY = "cm_user_settings";

  var PRESETS = {
    "1060p": { width: 1920, height: 1060, bitRate: 30000 },
    "1080p": { width: 1920, height: 1080, bitRate: 30000 },
    "1440p": { width: 2560, height: 1440, bitRate: 50000 },
    "720p": { width: 1280, height: 720, bitRate: 12000 },
  };

  var DEFAULTS = {
    // 画質・フレームレート
    resolution: "1060p", // HD = 1920x1060
    fps: 60,
    bitRate: 30000,
    // 遅延
    lowLatency: true, // ジッタバッファ/再生遅延を 0 に寄せる
    // UI
    uiMode: "auto", // "auto" | "mobile" | "pc"
    autoFullscreen: true,
    showFullscreenButton: true,
    fpsMeter: false,
    // 接続
    useProxy: true, // /api 経由のプロキシで接続を安定化
  };

  function load() {
    var saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch (e) {
      saved = {};
    }
    var s = Object.assign({}, DEFAULTS, saved);
    var p = PRESETS[s.resolution] || PRESETS["1060p"];
    s.width = p.width;
    s.height = p.height;
    if (!saved.bitRate) s.bitRate = p.bitRate;
    return s;
  }

  function detectMode(mode) {
    if (mode === "mobile" || mode === "pc") return mode;
    var touch = ("ontouchstart" in window) || (navigator.maxTouchPoints || 0) > 1;
    var narrow = Math.min(window.innerWidth, window.innerHeight) < 820;
    return touch && narrow ? "mobile" : "pc";
  }

  var S = load();

  window.CM_PRESETS = PRESETS;
  window.CM_SETTINGS_KEY = KEY;
  window.CM_SETTINGS_DEFAULTS = DEFAULTS;
  window.CM_SETTINGS = S;

  window.CM_HD_CONFIG = Object.assign({}, window.CM_HD_CONFIG || {}, {
    quality: "HD",
    width: S.width,
    height: S.height,
    fps: Number(S.fps) || 60,
    bitRate: Number(S.bitRate) || 30000,
    lowLatency: S.lowLatency !== false,
    meter: S.fpsMeter === true,
  });

  window.CM_FIT_CONFIG = Object.assign({}, window.CM_FIT_CONFIG || {}, {
    autoFullscreen: S.autoFullscreen !== false,
    showButton: S.showFullscreenButton !== false,
  });

  window.CM_UI_MODE = detectMode(S.uiMode);

  // <html> にモードを付与（CSS 側で mobileUI / PCUI を切り替える）
  function applyModeClass() {
    var el = document.documentElement;
    el.setAttribute("data-cm-ui", window.CM_UI_MODE);
    el.classList.toggle("cm-ui-mobile", window.CM_UI_MODE === "mobile");
    el.classList.toggle("cm-ui-pc", window.CM_UI_MODE === "pc");
  }
  applyModeClass();
  window.CM_APPLY_UI_MODE = function (mode) {
    window.CM_UI_MODE = detectMode(mode);
    applyModeClass();
    window.dispatchEvent(new CustomEvent("cm:uimode", { detail: window.CM_UI_MODE }));
  };

  window.CM_SAVE_SETTINGS = function (patch) {
    var next = Object.assign({}, S, patch || {});
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (e) {}
    return next;
  };
})();
