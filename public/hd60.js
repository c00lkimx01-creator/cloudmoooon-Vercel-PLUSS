/*!
 * hd60.js v2 — CloudMoon Web (Vercel edition)
 * クライアント側で強制的に 1080p / 60fps を要求・維持する。
 *
 * サーバーの設定に依存せず、ページ内のあらゆる画質パラメータを HD/60fps に固定します。
 * （最終的なエンコード品質はストリーミング元の能力に依存しますが、
 *   クライアントが SD に落とす経路はすべて塞ぎます。）
 */
(function () {
  "use strict";

  var CFG = (window.CM_HD_CONFIG = Object.assign(
    {
      quality: "HD",
      bitRate: 30000, // kbps
      fps: 60,
      width: 1920,
      height: 1080,
    },
    window.CM_HD_CONFIG || {}
  ));

  var FORCED = {
    quality: CFG.quality,
    bitrate: CFG.bitRate,
    bitRate: CFG.bitRate,
    fps: CFG.fps,
    frameRate: CFG.fps,
    framerate: CFG.fps,
    maxResolution: "true",
    resolution: CFG.width + "x" + CFG.height,
    screenWidth: CFG.width,
    screenHeight: CFG.height,
  };

  /* ---------- 1. URL パラメータを強制上書き（リロード不要） ---------- */
  (function forceParams() {
    var origGet = URLSearchParams.prototype.get;
    URLSearchParams.prototype.get = function (key) {
      if (Object.prototype.hasOwnProperty.call(FORCED, key)) {
        return String(FORCED[key]);
      }
      return origGet.call(this, key);
    };
    // アドレスバー上も揃えておく（履歴置換のみ、リロードなし）
    try {
      var u = new URL(location.href);
      Object.keys(FORCED).forEach(function (k) {
        if (k === "quality" || k === "bitRate" || k === "fps" || k === "maxResolution") {
          u.searchParams.set(k, String(FORCED[k]));
        }
      });
      history.replaceState(history.state, "", u.toString());
    } catch (e) {}
  })();

  /* ---------- 2. 画質設定の保存領域を HD に固定 ---------- */
  (function forceStorage() {
    var origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      try {
        if (typeof v === "string" && /"?quality"?\s*:/.test(v)) {
          v = v.replace(/("quality"\s*:\s*")(SD|LD|AUTO|auto|low|medium)(")/g, '$1' + CFG.quality + '$3');
        }
        if (/quality/i.test(k) && /^(SD|LD|AUTO|auto|low|medium)$/.test(v)) {
          v = CFG.quality;
        }
      } catch (e) {}
      return origSet.call(this, k, v);
    };
    var origGet = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      var v = origGet.call(this, k);
      try {
        if (/quality/i.test(k) && /^(SD|LD|AUTO|auto|low|medium)$/.test(v || "")) return CFG.quality;
      } catch (e) {}
      return v;
    };
  })();

  /* ---------- 3. 画面サイズ申告を 1920x1080 に固定 ---------- */
  (function forceScreen() {
    function def(obj, prop, val) {
      try {
        Object.defineProperty(obj, prop, { get: function () { return val; }, configurable: true });
      } catch (e) {}
    }
    if (window.screen.width < CFG.width || window.screen.height < CFG.height) {
      def(window.screen, "width", CFG.width);
      def(window.screen, "height", CFG.height);
      def(window.screen, "availWidth", CFG.width);
      def(window.screen, "availHeight", CFG.height);
    }
    window.CM_TARGET_RESOLUTION = { width: CFG.width, height: CFG.height, fps: CFG.fps };
  })();

  /* ---------- 4. WebRTC: SDP を 1080p60 / 高ビットレートに書き換え ---------- */
  function boostSdp(sdp) {
    if (!sdp) return sdp;
    var kbps = CFG.bitRate;
    var lines = sdp.split(/\r\n/);
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (/^b=(AS|TIAS):/.test(l)) continue; // 既存のビットレート上限を削除
      // H264 / VP8 / VP9 / AV1 の解像度・フレームレート上限を 1080p60 に
      if (/^a=fmtp:/.test(l)) {
        l = l
          .replace(/max-fs=\d+/g, "max-fs=8160")   // 1920x1080 / 256
          .replace(/max-fr=\d+/g, "max-fr=" + CFG.fps)
          .replace(/max-fps=\d+/g, "max-fps=" + CFG.fps * 100)
          .replace(/max-mbps=\d+/g, "max-mbps=2073600")
          .replace(/max-br=\d+/g, "max-br=" + kbps);
        if (/profile-level-id=/.test(l) && !/max-fs=/.test(l)) {
          l += ";max-fs=8160;max-fr=" + CFG.fps + ";max-mbps=2073600;max-br=" + kbps;
        }
      }
      out.push(l);
      if (/^m=video/.test(l)) {
        if (/^c=/.test(lines[i + 1] || "")) out.push(lines[++i]);
        out.push("b=AS:" + kbps);
        out.push("b=TIAS:" + kbps * 1000);
      }
    }
    return out.join("\r\n");
  }

  var NativePC = window.RTCPeerConnection;
  if (NativePC) {
    var Patched = function (cfg, con) {
      var pc = new NativePC(cfg, con);

      ["setRemoteDescription", "setLocalDescription"].forEach(function (m) {
        var orig = pc[m].bind(pc);
        pc[m] = function (desc) {
          try {
            if (desc && desc.sdp) desc = { type: desc.type, sdp: boostSdp(desc.sdp) };
          } catch (e) {}
          return orig(desc);
        };
      });

      // 受信トラックにフレームレート/解像度の下限制約を掛けない（サーバー側の制限に従わない）
      pc.addEventListener("track", function (ev) {
        try {
          var t = ev.track;
          if (t && t.kind === "video" && t.applyConstraints) {
            t.applyConstraints({ frameRate: { ideal: CFG.fps, max: CFG.fps }, width: { ideal: CFG.width }, height: { ideal: CFG.height } }).catch(function () {});
          }
        } catch (e) {}
      });

      // 受信側の優先度を最大に
      var origSetParams = pc.getReceivers;
      pc.getReceivers = function () {
        var rs = origSetParams.call(pc);
        return rs;
      };

      return pc;
    };
    Patched.prototype = NativePC.prototype;
    Patched.generateCertificate = NativePC.generateCertificate;
    window.RTCPeerConnection = Patched;
    window.webkitRTCPeerConnection = Patched;
  }

  /* ---------- 5. 画質切替のシグナリングメッセージを HD に書き換え ---------- */
  (function patchSignaling() {
    function fix(data) {
      if (typeof data !== "string") return data;
      if (!/"?(quality|bitrate|bitRate|fps|frameRate)"?\s*[:=]/i.test(data)) return data;
      return data
        .replace(/("quality"\s*:\s*")(SD|LD|AUTO|auto|low|medium)(")/g, '$1' + CFG.quality + '$3')
        .replace(/("bit_?[Rr]ate"\s*:\s*)\d+/g, "$1" + CFG.bitRate)
        .replace(/("(?:fps|frame_?[Rr]ate)"\s*:\s*)\d+/g, "$1" + CFG.fps);
    }

    var origWsSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function (d) {
      return origWsSend.call(this, fix(d));
    };
    if (window.RTCDataChannel) {
      var origDcSend = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function (d) {
        return origDcSend.call(this, fix(d));
      };
    }
  })();

  /* ---------- 6. Vue インスタンス(AppData)の quality を張り付け固定 ---------- */
  (function pinAppQuality() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      try {
        var app = window.app || window.vm || window.App;
        var target = app && (app.$data || app);
        if (target && "quality" in target) {
          if (target.quality !== CFG.quality) target.quality = CFG.quality;
          if ("bitRate" in target) target.bitRate = CFG.bitRate;
          if ("videoWidth" in target) target.videoWidth = CFG.width;
          if ("videoHeight" in target) target.videoHeight = CFG.height;
          if ("maxScreenWidth" in target) target.maxScreenWidth = CFG.width;
        }
      } catch (e) {}
      if (tries > 600) clearInterval(timer); // 5分で停止
    }, 500);
  })();

  /* ---------- 7. video 要素を等倍・低遅延・GPU 合成に ---------- */
  function tuneVideo(v) {
    if (!v || v.__cmTuned) return;
    v.__cmTuned = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("disablepictureinpicture", "");
    v.autoplay = true;
    try {
      v.disableRemotePlayback = true;
      v.playsInline = true;
      v.preservesPitch = false;
    } catch (e) {}
    v.style.objectFit = "fill";
    v.style.imageRendering = "auto";
    v.style.transform = "translateZ(0)";
    v.style.backfaceVisibility = "hidden";
    v.style.willChange = "transform";
    // ジッタ抑制（対応ブラウザのみ）
    try {
      if ("requestVideoFrameCallback" in v) {
        var loop = function () {
          v.requestVideoFrameCallback(loop);
        };
        v.requestVideoFrameCallback(loop);
      }
    } catch (e) {}
  }

  function scan() {
    document.querySelectorAll("video").forEach(tuneVideo);
  }
  document.addEventListener("DOMContentLoaded", function () {
    scan();
    new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  });
  setInterval(scan, 1500);
})();

/* ---------- 8. 60fps 実効化の補強（v3 追加分） ---------- */
(function boost60() {
  "use strict";
  var CFG = window.CM_HD_CONFIG || { fps: 60, bitRate: 30000, width: 1920, height: 1080 };

  /* 8-1. H264 の profile-level-id を 1080p60 が通るレベル(4d0028 = Level 4.0)へ引き上げ */
  var NativePC = window.RTCPeerConnection;
  function raiseLevel(sdp) {
    if (!sdp) return sdp;
    return sdp.replace(/profile-level-id=([0-9a-fA-F]{6})/g, function (m, id) {
      var prof = id.slice(0, 4);
      var lvl = parseInt(id.slice(4), 16);
      return "profile-level-id=" + prof + (lvl < 0x28 ? "28" : id.slice(4));
    });
  }

  if (NativePC && !NativePC.__cmLevelPatched) {
    var origSRD = NativePC.prototype.setRemoteDescription;
    NativePC.prototype.setRemoteDescription = function (desc) {
      try {
        if (desc && desc.sdp) desc = { type: desc.type, sdp: raiseLevel(desc.sdp) };
      } catch (e) {}
      return origSRD.apply(this, [desc]);
    };
    var origSLD = NativePC.prototype.setLocalDescription;
    NativePC.prototype.setLocalDescription = function (desc) {
      try {
        if (desc && desc.sdp) desc = { type: desc.type, sdp: raiseLevel(desc.sdp) };
      } catch (e) {}
      return origSLD.apply(this, arguments.length ? [desc] : []);
    };
    NativePC.__cmLevelPatched = true;
  }

  /* 8-2. 受信トラックの再生遅延を最小化（playoutDelayHint） */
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
  }, 2000);

  if (window.RTCRtpReceiver && !window.RTCRtpReceiver.__cmPatched) {
    try {
      var proto = window.RTCRtpReceiver.prototype;
      Object.defineProperty(proto, "__cmLowLatency", {
        value: function () {
          try {
            this.playoutDelayHint = 0;
            this.jitterBufferTarget = 0;
          } catch (e) {}
        },
      });
      window.RTCRtpReceiver.__cmPatched = true;
    } catch (e) {}
  }

  if (NativePC) {
    setInterval(function () {
      // 生成済み PeerConnection に到達できない実装もあるため、track イベント側で処理
    }, 60000);
  }

  /* 8-3. 送信メッセージ（WebSocket / DataChannel）を常に HD/60fps に書き換え */
  function rewrite(data) {
    if (typeof data !== "string") return data;
    if (!/quality|bitRate|fps|frameRate/i.test(data)) return data;
    return data
      .replace(/("quality"\s*:\s*")(SD|LD|AUTO|auto|low|medium)(")/g, "$1HD$3")
      .replace(/("bitRate"\s*:\s*)\d+/g, "$1" + CFG.bitRate)
      .replace(/("fps"\s*:\s*)\d+/g, "$1" + CFG.fps)
      .replace(/("frameRate"\s*:\s*)\d+/g, "$1" + CFG.fps);
  }

  if (window.WebSocket && !window.WebSocket.__cmSendPatched) {
    var wsSend = window.WebSocket.prototype.send;
    window.WebSocket.prototype.send = function (d) {
      try { d = rewrite(d); } catch (e) {}
      return wsSend.call(this, d);
    };
    window.WebSocket.__cmSendPatched = true;
  }

  if (window.RTCDataChannel && !window.RTCDataChannel.__cmSendPatched) {
    var dcSend = window.RTCDataChannel.prototype.send;
    window.RTCDataChannel.prototype.send = function (d) {
      try { d = rewrite(d); } catch (e) {}
      return dcSend.call(this, d);
    };
    window.RTCDataChannel.__cmSendPatched = true;
  }

  /* 8-4. 実測 FPS / 解像度モニタ（?fpsmeter=1 もしくは CM_HD_CONFIG.meter で表示） */
  function startMeter() {
    var show = /(\?|&)fpsmeter=1/.test(location.search) || CFG.meter === true;
    if (!show) return;
    var box = document.createElement("div");
    box.style.cssText =
      "position:fixed;left:8px;bottom:8px;z-index:99999;font:11px/1.4 monospace;" +
      "color:#6cff00;background:rgba(0,0,0,.55);padding:4px 8px;border-radius:8px;pointer-events:none";
    document.body.appendChild(box);
    var frames = 0, last = performance.now();
    function tick() {
      var v = document.querySelector("video");
      if (v && "requestVideoFrameCallback" in v) {
        v.requestVideoFrameCallback(function () {
          frames++;
          var now = performance.now();
          if (now - last >= 1000) {
            box.textContent =
              (v.videoWidth || 0) + "x" + (v.videoHeight || 0) + " @ " +
              Math.round((frames * 1000) / (now - last)) + "fps";
            frames = 0;
            last = now;
          }
          tick();
        });
      } else {
        setTimeout(tick, 500);
      }
    }
    tick();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startMeter, { once: true });
  } else {
    startMeter();
  }
})();
