/*!
 * cm-proxy.js — 接続安定化用の同一オリジンプロキシ
 *
 * CloudMoon の HTTP API 呼び出しを Vercel の rewrite（/cmapi/... ）経由に付け替える。
 * ・CORS / 混在コンテンツによる失敗を防ぐ
 * ・Vercel のエッジ経由になり、経路が安定して HD ストリームの初期化が失敗しにくい
 *
 * WebSocket / WebRTC は Vercel の静的 rewrite ではプロキシできないため直結のまま。
 * 設定パネルの「プロキシ接続で安定化」で ON / OFF。
 */
(function () {
  "use strict";

  var S = window.CM_SETTINGS || {};
  if (S.useProxy === false) return;

  // host -> 同一オリジンのプレフィックス（vercel.json の rewrites と対応）
  var MAP = {
    "api.cloudmoonapp.com": "/cmapi",
    "web.cloudmoonapp.com": "/cmweb",
    "cloudmoonapp.com": "/cmroot",
  };

  function map(url) {
    try {
      if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return url;
      var u = new URL(url, location.href);
      var prefix = MAP[u.hostname];
      if (!prefix) return url;
      return prefix + u.pathname + u.search + u.hash;
    } catch (e) {
      return url;
    }
  }

  window.CM_PROXY_MAP_URL = map;

  /* fetch */
  if (window.fetch && !window.fetch.__cmProxied) {
    var origFetch = window.fetch;
    var patched = function (input, init) {
      try {
        if (typeof input === "string") input = map(input);
        else if (input && input.url) {
          var mapped = map(input.url);
          if (mapped !== input.url) input = new Request(mapped, input);
        }
      } catch (e) {}
      return origFetch.call(this, input, init);
    };
    patched.__cmProxied = true;
    window.fetch = patched;
  }

  /* XMLHttpRequest */
  if (window.XMLHttpRequest && !XMLHttpRequest.prototype.__cmProxied) {
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var args = Array.prototype.slice.call(arguments);
      args[1] = map(url);
      return origOpen.apply(this, args);
    };
    XMLHttpRequest.prototype.__cmProxied = true;
  }
})();
