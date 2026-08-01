/*!
 * fit.js — CloudMoon Web プレイ画面のフルスクリーン・レターボックス表示
 *
 * ゲームごとに解像度・縦横比がバラバラでも、アスペクト比を保ったまま
 * 画面いっぱいに最大表示する（余白は黒帯）。
 *
 * 座標ズレ対策として <video> 側の object-fit は fill のまま、
 * ラッパー要素（#video-wrapper）自体を正しい比率のボックスにリサイズする。
 * canvas も同じラッパーを 100% で埋めるため、タッチ/マウス座標は常に一致する。
 */
(function () {
  "use strict";

  var CFG = (window.CM_FIT_CONFIG = Object.assign(
    {
      autoFullscreen: true, // ストリーム開始時に自動でフルスクリーン要求
      showButton: true, // 右上にフルスクリーンボタンを表示
      defaultAspect: 16 / 9,
    },
    window.CM_FIT_CONFIG || {}
  ));

  /* ---------- スタイル注入 ---------- */
  var css = [
    "html, body { margin:0; padding:0; background:#000; overscroll-behavior:none; }",
    /* 余白パディングを排して映像を最大化 */
    ".container, .container.has-a-div, .container.hide-vertical {",
    "  padding: 0 !important; width: 100% !important; height: 100% !important;",
    "  background: #000 !important;",
    "}",
    ".game, #gameWrapper {",
    "  position: relative !important; width: 100% !important; height: 100% !important;",
    "  display: flex !important; align-items: center !important; justify-content: center !important;",
    "  background: #000 !important; overflow: hidden !important;",
    "}",
    ".video-wrapper, #video-wrapper {",
    "  position: relative !important; overflow: hidden !important;",
    "  background: #000 !important; margin: 0 auto !important;",
    "}",
    /* 映像は等倍・低遅延・GPU 合成 */
    "#remote-video {",
    "  width: 100% !important; height: 100% !important; object-fit: fill !important;",
    "  display: block !important; background: #000 !important;",
    "  transform: translateZ(0); backface-visibility: hidden;",
    "}",
    "#canvasCoc { position:absolute !important; inset:0 !important; width:100% !important; height:100% !important; }",
    ".loading-video-body { aspect-ratio: auto !important; width:100% !important; height:100% !important; object-fit: contain !important; }",
    /* フルスクリーンボタン */
    "#cm-fit-btn {",
    "  position: fixed; top: 12px; right: 12px; z-index: 99999;",
    "  width: 40px; height: 40px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.15);",
    "  background: rgba(15,23,42,0.55); backdrop-filter: blur(6px); color: #fff;",
    "  display: flex; align-items: center; justify-content: center; cursor: pointer;",
    "  opacity: 0.25; transition: opacity .2s, transform .1s, box-shadow .2s;",
    "}",
    "#cm-fit-btn:hover { opacity: 1; box-shadow: 0 0 18px rgba(139,92,246,0.45); border-color: rgba(139,92,246,0.6); }",
    "#cm-fit-btn:active { transform: scale(0.94); }",
    "#cm-fit-btn svg { width: 20px; height: 20px; }",
  ].join("\n");

  function injectStyle() {
    var s = document.createElement("style");
    s.id = "cm-fit-style";
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  if (document.head) injectStyle();
  else document.addEventListener("DOMContentLoaded", injectStyle, { once: true });

  /* ---------- レターボックス計算 ---------- */
  var lastW = 0,
    lastH = 0,
    applying = false;

  function aspectOf(video) {
    var w = video.videoWidth || 0;
    var h = video.videoHeight || 0;
    if (!w || !h) {
      var t = window.CM_TARGET_RESOLUTION;
      if (t && t.width && t.height) return t.width / t.height;
      return CFG.defaultAspect;
    }
    var a = w / h;
    // 縦持ちゲームの回転表示時は比率を反転
    if (video.classList.contains("rotate")) a = 1 / a;
    return a;
  }

  function fit() {
    var video = document.getElementById("remote-video");
    var wrapper = document.getElementById("video-wrapper");
    if (!video || !wrapper) return;

    var host = wrapper.parentElement || document.body;
    var availW = host.clientWidth || window.innerWidth;
    var availH = host.clientHeight || window.innerHeight;
    if (!availW || !availH) return;

    var a = aspectOf(video);
    var w = availW;
    var h = Math.round(w / a);
    if (h > availH) {
      h = availH;
      w = Math.round(h * a);
    }

    if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
    lastW = w;
    lastH = h;

    applying = true;
    wrapper.style.setProperty("width", w + "px", "important");
    wrapper.style.setProperty("height", h + "px", "important");
    // アプリ側の内部状態（キーボードレイアウト計算などが参照）も揃える
    try {
      var vm = wrapper.__vue__ || (document.querySelector("#app") || {}).__vue__;
      if (vm) {
        if (typeof vm.videoWidth !== "undefined") vm.videoWidth = w;
        if (typeof vm.videoHeight !== "undefined") vm.videoHeight = h;
      }
    } catch (e) {}
    setTimeout(function () {
      applying = false;
    }, 0);
  }

  function scheduleFit() {
    if (applying) return;
    window.requestAnimationFrame(fit);
  }

  window.CM_FIT = { fit: fit, refit: function () { lastW = lastH = 0; fit(); } };

  /* ---------- 監視 ---------- */
  function watch() {
    var video = document.getElementById("remote-video");
    var wrapper = document.getElementById("video-wrapper");
    if (!video || !wrapper) return false;

    ["loadedmetadata", "resize", "playing", "canplay"].forEach(function (ev) {
      video.addEventListener(ev, function () {
        lastW = lastH = 0;
        scheduleFit();
      });
    });

    // アプリ側が style を書き換えたら再計算（無限ループ防止のため applying を見る）
    new MutationObserver(function () {
      if (!applying) scheduleFit();
    }).observe(wrapper, { attributes: true, attributeFilter: ["style", "class"] });

    new MutationObserver(function () {
      lastW = lastH = 0;
      scheduleFit();
    }).observe(video, { attributes: true, attributeFilter: ["class"] });

    ["resize", "orientationchange", "fullscreenchange", "webkitfullscreenchange"].forEach(
      function (ev) {
        window.addEventListener(ev, function () {
          lastW = lastH = 0;
          scheduleFit();
        });
      }
    );

    if (window.ResizeObserver) {
      var host = wrapper.parentElement;
      if (host) new ResizeObserver(function () { lastW = lastH = 0; scheduleFit(); }).observe(host);
    }

    // 保険（アプリが遅延して比率を変える場合）
    setInterval(scheduleFit, 1000);
    scheduleFit();
    return true;
  }

  /* ---------- フルスクリーン ---------- */
  function requestFullscreen() {
    var el = document.documentElement;
    var fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (!fn) return Promise.resolve();
    try {
      var p = fn.call(el, { navigationUI: "hide" });
      return p && p.catch ? p.catch(function () {}) : Promise.resolve();
    } catch (e) {
      return Promise.resolve();
    }
  }

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function toggleFullscreen() {
    if (isFullscreen()) {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) try { ex.call(document); } catch (e) {}
    } else {
      requestFullscreen();
    }
    lastW = lastH = 0;
    setTimeout(fit, 120);
  }

  window.CM_FIT_TOGGLE = toggleFullscreen;

  function addButton() {
    if (!CFG.showButton || document.getElementById("cm-fit-btn")) return;
    var b = document.createElement("div");
    b.id = "cm-fit-btn";
    b.title = "フルスクリーン (F11)";
    b.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M16 21h3a2 2 0 0 0 2-2v-3M8 21H5a2 2 0 0 1-2-2v-3"/></svg>';
    b.addEventListener("click", toggleFullscreen);
    document.body.appendChild(b);
  }

  function autoFullscreen() {
    if (!CFG.autoFullscreen) return;
    // ブラウザの制約でユーザー操作が必要なため、最初のクリック/キー入力で要求
    var once = function () {
      if (!isFullscreen()) requestFullscreen();
      window.removeEventListener("pointerdown", once, true);
      window.removeEventListener("keydown", once, true);
    };
    window.addEventListener("pointerdown", once, true);
    window.addEventListener("keydown", once, true);
  }

  function boot() {
    addButton();
    autoFullscreen();
    if (!watch()) {
      var tries = 0;
      var t = setInterval(function () {
        if (watch() || ++tries > 120) clearInterval(t);
      }, 250);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
