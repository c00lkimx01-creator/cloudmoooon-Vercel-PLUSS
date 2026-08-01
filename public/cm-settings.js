/*!
 * cm-settings.js — プレイ中に開けるユーザー設定パネル
 *
 * ・HD 画質（1060p / 1080p / 1440p / 720p）と fps、ビットレート
 * ・遅延ゼロモード（jitterBufferTarget / playoutDelayHint = 0）
 * ・mobileUI / PCUI の切り替え（プレイ中に即反映）
 * ・フルスクリーン挙動、FPS メーター、プロキシ接続
 *
 * 設定は localStorage("cm_user_settings") に保存され、cm-config.js が起動時に読み込む。
 */
(function () {
  "use strict";

  var S = window.CM_SETTINGS || {};
  var PRESETS = window.CM_PRESETS || {};

  /* ---------------- 低遅延の実適用 ---------------- */
  (function lowLatency() {
    if (window.CM_HD_CONFIG && window.CM_HD_CONFIG.lowLatency === false) return;
    var NativePC = window.RTCPeerConnection;
    if (!NativePC || NativePC.__cmLatencyPatched) return;

    function tune(pc) {
      try {
        (pc.getReceivers() || []).forEach(function (r) {
          try {
            r.playoutDelayHint = 0;
            r.jitterBufferTarget = 0;
            if (r.track && r.track.kind === "video") r.track.contentHint = "motion";
          } catch (e) {}
        });
      } catch (e) {}
    }

    var origAdd = NativePC.prototype.addEventListener;
    NativePC.prototype.addEventListener = function (type, fn, opts) {
      if (type === "track") {
        var self = this;
        var wrapped = function (ev) {
          tune(self);
          return fn.apply(this, arguments);
        };
        return origAdd.call(this, type, wrapped, opts);
      }
      return origAdd.call(this, type, fn, opts);
    };

    var origSRD = NativePC.prototype.setRemoteDescription;
    NativePC.prototype.setRemoteDescription = function () {
      var self = this;
      var p = origSRD.apply(this, arguments);
      try {
        Promise.resolve(p).then(function () {
          tune(self);
          setTimeout(function () { tune(self); }, 1500);
        });
      } catch (e) {}
      return p;
    };

    // 既に生成済みの接続にも定期的に適用
    setInterval(function () {
      try {
        document.querySelectorAll("video").forEach(function (v) {
          var s = v.srcObject;
          if (!s) return;
          (s.getVideoTracks() || []).forEach(function (t) {
            if (t.contentHint !== "motion") t.contentHint = "motion";
          });
        });
      } catch (e) {}
    }, 3000);

    NativePC.__cmLatencyPatched = true;
  })();

  /* ---------------- 入力遅延の削減（描画/イベント） ---------------- */
  (function inputLatency() {
    function harden() {
      try {
        document.querySelectorAll("#remote-video, #canvasCoc, .video-wrapper, #video-wrapper").forEach(function (el) {
          el.style.touchAction = "none";
          el.style.webkitTapHighlightColor = "transparent";
        });
      } catch (e) {}
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", harden, { once: true });
    } else harden();
    setInterval(harden, 3000);
  })();

  /* ---------------- 設定パネル UI ---------------- */
  var css = [
    "#cm-set-btn{position:fixed;top:12px;right:60px;z-index:99999;width:40px;height:40px;border-radius:999px;",
    "border:1px solid rgba(255,255,255,.15);background:rgba(15,23,42,.55);backdrop-filter:blur(6px);color:#fff;",
    "display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.25;transition:opacity .2s,transform .1s}",
    "#cm-set-btn:hover{opacity:1;border-color:rgba(139,92,246,.6);box-shadow:0 0 18px rgba(139,92,246,.45)}",
    "#cm-set-btn:active{transform:scale(.94)}",
    "#cm-set-btn svg{width:20px;height:20px}",
    "#cm-set-panel{position:fixed;top:0;right:0;bottom:0;width:min(360px,92vw);z-index:100000;",
    "background:rgba(21,29,35,.96);backdrop-filter:blur(14px);border-left:1px solid rgba(255,255,255,.08);",
    "color:#e8edf2;font:13px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;",
    "transform:translateX(100%);transition:transform .22s ease;overflow-y:auto;padding:18px 18px 40px}",
    "#cm-set-panel.open{transform:none}",
    "#cm-set-panel h3{margin:0 0 14px;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:space-between}",
    "#cm-set-panel h3 button{background:none;border:0;color:#9aa7b4;font-size:20px;cursor:pointer;line-height:1}",
    "#cm-set-panel .sec{margin:0 0 18px}",
    "#cm-set-panel .lbl{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8b98a5;margin:0 0 7px}",
    "#cm-set-panel .seg{display:flex;gap:6px;flex-wrap:wrap}",
    "#cm-set-panel .seg button{flex:1 1 auto;min-width:64px;padding:8px 6px;border-radius:10px;cursor:pointer;",
    "border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#cfd8e0;font-size:12px;font-weight:600}",
    "#cm-set-panel .seg button.on{background:#8b5cf6;border-color:#8b5cf6;color:#fff}",
    "#cm-set-panel .row{display:flex;align-items:center;justify-content:space-between;padding:9px 0;",
    "border-bottom:1px solid rgba(255,255,255,.06)}",
    "#cm-set-panel .row span{font-size:12.5px}",
    "#cm-set-panel .sw{width:42px;height:24px;border-radius:999px;background:rgba(255,255,255,.14);position:relative;",
    "cursor:pointer;border:0;flex:0 0 auto}",
    "#cm-set-panel .sw::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;",
    "background:#fff;transition:transform .16s}",
    "#cm-set-panel .sw.on{background:#8b5cf6}",
    "#cm-set-panel .sw.on::after{transform:translateX(18px)}",
    "#cm-set-panel input[type=range]{width:100%;accent-color:#8b5cf6}",
    "#cm-set-panel .val{color:#8b5cf6;font-weight:700}",
    "#cm-set-panel .apply{width:100%;margin-top:8px;padding:11px;border-radius:12px;border:0;background:#8b5cf6;",
    "color:#fff;font-weight:700;font-size:13px;cursor:pointer}",
    "#cm-set-panel .note{color:#7d8a97;font-size:11px;margin-top:10px}",
    "html.cm-ui-mobile #cm-set-btn,html.cm-ui-mobile #cm-fit-btn{top:8px;width:36px;height:36px}",
    "html.cm-ui-mobile #cm-set-btn{right:52px}",
  ].join("");

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }

  function build() {
    if (document.getElementById("cm-set-btn")) return;
    var style = el("style");
    style.textContent = css;
    document.head.appendChild(style);

    var btn = el("button", { id: "cm-set-btn", "aria-label": "設定" },
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 13H3.5a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 3.6V3.5a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.6 1.6 0 0 0 20.4 10h.1a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1 1z"/></svg>');
    document.body.appendChild(btn);

    var panel = el("div", { id: "cm-set-panel" });
    panel.innerHTML = [
      '<h3>設定<button id="cm-set-close" aria-label="閉じる">&times;</button></h3>',
      '<div class="sec"><div class="lbl">HD 画質</div><div class="seg" id="cm-res">',
      Object.keys(PRESETS).map(function (k) {
        return '<button data-v="' + k + '">' + k + "</button>";
      }).join(""),
      "</div></div>",
      '<div class="sec"><div class="lbl">フレームレート</div><div class="seg" id="cm-fps">',
      [30, 60, 90, 120].map(function (f) { return '<button data-v="' + f + '">' + f + "fps</button>"; }).join(""),
      "</div></div>",
      '<div class="sec"><div class="lbl">ビットレート <span class="val" id="cm-br-val"></span></div>',
      '<input type="range" id="cm-br" min="4000" max="80000" step="1000"></div>',
      '<div class="sec"><div class="lbl">UI モード</div><div class="seg" id="cm-ui">',
      '<button data-v="auto">自動</button><button data-v="mobile">mobileUI</button><button data-v="pc">PCUI</button>',
      "</div></div>",
      '<div class="sec"><div class="lbl">動作</div>',
      '<div class="row"><span>遅延ゼロモード</span><button class="sw" id="cm-lat"></button></div>',
      '<div class="row"><span>自動フルスクリーン</span><button class="sw" id="cm-fs"></button></div>',
      '<div class="row"><span>フルスクリーンボタン</span><button class="sw" id="cm-fsb"></button></div>',
      '<div class="row"><span>FPS メーター</span><button class="sw" id="cm-meter"></button></div>',
      '<div class="row"><span>プロキシ接続で安定化</span><button class="sw" id="cm-proxy"></button></div>',
      "</div>",
      '<button class="apply" id="cm-apply">保存して再接続</button>',
      '<div class="note">UI モードは保存せずに即切り替わります。画質・fps・ビットレート・プロキシはストリーム再接続後に反映されます。</div>',
    ].join("");
    document.body.appendChild(panel);

    /* --- 状態を描画 --- */
    function paintSeg(id, value) {
      var wrap = panel.querySelector(id);
      if (!wrap) return;
      wrap.querySelectorAll("button").forEach(function (b) {
        b.classList.toggle("on", String(b.dataset.v) === String(value));
      });
    }
    function paintSw(id, on) {
      var b = panel.querySelector(id);
      if (b) b.classList.toggle("on", !!on);
    }

    var draft = Object.assign({}, S);

    function repaint() {
      paintSeg("#cm-res", draft.resolution);
      paintSeg("#cm-fps", draft.fps);
      paintSeg("#cm-ui", draft.uiMode);
      panel.querySelector("#cm-br").value = draft.bitRate;
      panel.querySelector("#cm-br-val").textContent = Math.round(draft.bitRate / 1000) + " Mbps";
      paintSw("#cm-lat", draft.lowLatency !== false);
      paintSw("#cm-fs", draft.autoFullscreen !== false);
      paintSw("#cm-fsb", draft.showFullscreenButton !== false);
      paintSw("#cm-meter", draft.fpsMeter === true);
      paintSw("#cm-proxy", draft.useProxy !== false);
    }
    repaint();

    function segHandler(id, key, cast) {
      panel.querySelector(id).addEventListener("click", function (e) {
        var b = e.target.closest("button[data-v]");
        if (!b) return;
        draft[key] = cast ? cast(b.dataset.v) : b.dataset.v;
        if (key === "resolution" && PRESETS[draft.resolution]) {
          draft.bitRate = PRESETS[draft.resolution].bitRate;
        }
        if (key === "uiMode" && window.CM_APPLY_UI_MODE) window.CM_APPLY_UI_MODE(draft.uiMode);
        repaint();
      });
    }
    segHandler("#cm-res", "resolution");
    segHandler("#cm-fps", "fps", Number);
    segHandler("#cm-ui", "uiMode");

    panel.querySelector("#cm-br").addEventListener("input", function (e) {
      draft.bitRate = Number(e.target.value);
      panel.querySelector("#cm-br-val").textContent = Math.round(draft.bitRate / 1000) + " Mbps";
    });

    [["#cm-lat", "lowLatency"], ["#cm-fs", "autoFullscreen"], ["#cm-fsb", "showFullscreenButton"],
     ["#cm-meter", "fpsMeter"], ["#cm-proxy", "useProxy"]].forEach(function (pair) {
      var sw = panel.querySelector(pair[0]);
      sw.addEventListener("click", function () {
        draft[pair[1]] = !sw.classList.contains("on");
        repaint();
      });
    });


    panel.querySelector("#cm-apply").addEventListener("click", function () {
      if (window.CM_SAVE_SETTINGS) window.CM_SAVE_SETTINGS(draft);
      location.reload();
    });

    function open(v) { panel.classList.toggle("open", v); }
    btn.addEventListener("click", function () { open(!panel.classList.contains("open")); });
    panel.querySelector("#cm-set-close").addEventListener("click", function () { open(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") open(false);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", build, { once: true });
  } else build();
})();
