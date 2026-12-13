/* 共用小工具。没有依赖，也没有构建步骤。 */

window.$ = function (sel, root) { return (root || document).querySelector(sel); };
window.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

window.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

window.fmtSec = function (ms) {
  if (ms === null || ms === undefined) return "";
  return (ms / 1000).toFixed(1);
};

window.fmtSize = function (bytes) {
  if (!bytes) return "";
  var mb = bytes / 1024 / 1024;
  return mb >= 1 ? mb.toFixed(1) + " MB" : (bytes / 1024).toFixed(0) + " KB";
};

/* 把 code + 时间区间渲染成中文；表里没有的 code 直接显示 code，方便发现契约漂移 */
window.evidenceText = function (ev) {
  var tpl = (window.EVIDENCE_TEXT || {})[ev.code];
  if (!tpl) return "未登记的线索类型：" + ev.code + "（请检查 evidence_codes.json）";
  return tpl
    .replace("{start}", window.fmtSec(ev.start_ms))
    .replace("{end}", window.fmtSec(ev.end_ms));
};

window.labelText = function (label) {
  if (label === "fake") return "检测到可疑合成痕迹";
  if (label === "real") return "未检测到明显合成痕迹";
  return "无法判定";
};

window.labelTag = function (label) {
  if (label === "fake") return "可疑";
  if (label === "real") return "未见异常";
  return "无法判定";
};

/* 页面之间传结果。真接口接上后换成 case_id + fetch 就行。 */
window.saveCase = function (caseKey, mode) {
  try {
    sessionStorage.setItem("dfv.case", JSON.stringify({ caseKey: caseKey, mode: mode, at: Date.now() }));
  } catch (e) { /* file:// 下某些浏览器禁用 storage，忽略 */ }
};

window.loadCase = function () {
  try {
    var raw = sessionStorage.getItem("dfv.case");
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return { caseKey: "face-swap", mode: "deep" };
};

/* 演示用的哈希，纯占位：真实取证链由后端算，前端只展示 */
window.fakeHash = function (seed) {
  var h = 2166136261;
  for (var i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  var out = "";
  var x = h >>> 0;
  for (var j = 0; j < 4; j++) {
    x = Math.imul(x ^ (x >>> 13), 2654435761) >>> 0;
    out += x.toString(16).padStart(8, "0");
  }
  return out.slice(0, 24);
};

/* ---------- 水波切换：以点击处为圆心扩散 ----------
   用 View Transitions 做新旧画面的圆形裁剪；
   不支持它的浏览器直接切换，不报错。 */
function rippleSwitch(change, ev) {
  var x = (ev && ev.clientX) || window.innerWidth / 2;
  var y = (ev && ev.clientY) || 40;

  if (!document.startViewTransition) { change(); return; }

  var t = document.startViewTransition(change);
  t.ready.then(function () {
    var r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    document.documentElement.animate(
      [
        { clipPath: "circle(0px at " + x + "px " + y + "px)" },
        { clipPath: "circle(" + r + "px at " + x + "px " + y + "px)" }
      ],
      {
        duration: 560,
        easing: "cubic-bezier(.2, .7, .3, 1)",
        pseudoElement: "::view-transition-new(root)"
      }
    );
  }).catch(function () { /* 动画失败不影响切换本身 */ });
}

/* ---------- 检测记录：存在本机 ---------- */
window.newCaseNo = function () {
  var d = new Date();
  var p = function (n) { return String(n).padStart(2, "0"); };
  var ymd = "" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  var rnd = Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0");
  return "JW-" + ymd + "-" + rnd;
};

window.nowLabel = function () {
  var d = new Date();
  var p = function (n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
    " " + p(d.getHours()) + ":" + p(d.getMinutes());
};

window.getHistory = function () {
  try { return JSON.parse(localStorage.getItem("dfv.history") || "[]"); } catch (e) { return []; }
};

window.addHistory = function (rec) {
  try {
    var list = window.getHistory();
    list.unshift(rec);
    localStorage.setItem("dfv.history", JSON.stringify(list.slice(0, 60)));
  } catch (e) { /* 无痕模式忽略 */ }
};

/* 本机记录在前，演示数据在后 */
window.allRecords = function () {
  return window.getHistory().concat(window.RECENT || []);
};

/* 顶部安全提示条：可关闭，关掉后记住 */
(function safetyBar() {
  var bar = document.getElementById("safetyBar");
  if (!bar) return;
  try {
    if (localStorage.getItem("dfv.safetyBar") === "off") { bar.style.display = "none"; return; }
  } catch (e) { /* 无痕模式忽略 */ }
  var btn = bar.querySelector(".safety-close");
  if (!btn) return;
  btn.addEventListener("click", function () {
    bar.style.display = "none";
    try { localStorage.setItem("dfv.safetyBar", "off"); } catch (e) { /* ignore */ }
  });
})();

/* ---------- 显示偏好：白天 / 黑夜、老年模式 ----------
   两项设置存在 localStorage，两个页面共用。
   老年模式不是"放大镜"：字号、行距、点击区域、对比度一起放大，
   因为这个项目要照顾的正是容易上当、眼花、手不稳的老人。 */
(function displayPrefs() {
  var root = document.documentElement;
  var KEY_THEME = "dfv.theme";
  var KEY_SENIOR = "dfv.senior";

  function get(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }
  function set(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* 无痕模式忽略 */ }
  }

  function paintTheme(theme) {
    root.setAttribute("data-theme", theme);
    var btn = $("#themeBtn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
    var ico = btn.querySelector(".ico");
    var txt = btn.querySelector(".txt");
    if (ico) ico.textContent = theme === "light" ? "☀" : "☾";
    if (txt) txt.textContent = theme === "light" ? "白天模式" : "黑夜模式";
    btn.title = theme === "light" ? "切换到黑夜模式" : "切换到白天模式";
  }

  function paintSenior(on) {
    if (on) root.setAttribute("data-senior", "1");
    else root.removeAttribute("data-senior");
    var btn = $("#seniorBtn");
    if (!btn) return;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    var txt = btn.querySelector(".txt");
    if (txt) txt.textContent = on ? "老年模式 · 已开" : "老年模式";
    btn.title = on ? "关闭老年模式" : "开启老年模式：字更大、对比更强、按钮更好按";
  }

  /* 初始状态以 <html> 上已有的属性为准（由 head 里的脚本提前写入），
     没有属性时再回落到 localStorage 或默认值。 */
  paintTheme(root.getAttribute("data-theme") || get(KEY_THEME, "light"));
  paintSenior(root.getAttribute("data-senior") === "1" || get(KEY_SENIOR, "0") === "1");

  var themeBtn = $("#themeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function (ev) {
      var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      rippleSwitch(function () { paintTheme(next); }, ev);
      set(KEY_THEME, next);
    });
  }

  var seniorBtn = $("#seniorBtn");
  if (seniorBtn) {
    seniorBtn.addEventListener("click", function () {
      var on = root.getAttribute("data-senior") === "1";
      paintSenior(!on);
      set(KEY_SENIOR, on ? "0" : "1");
    });
  }
})();

