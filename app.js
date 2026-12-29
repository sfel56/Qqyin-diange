(function () {
  var API_KEY = "256809bdb6e0732d70a1c36c956a4a5c56c9679924ae7830fa54b57c438668fe";
  var API_BASE = "https://cyapi.top/API/qq_music.php";
  var THEME_KEY = "qqy-theme";
  var PLACEHOLDER = "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 fill=%22%2326344c%22/><text x=%2250%22 y=%2262%22 font-size=%2240%22 text-anchor=%22middle%22>&#127925;</text></svg>";

  function $(id) { return document.getElementById(id); }
  var searchInput = $("searchInput");
  var searchBtn = $("searchBtn");
  var resultArea = $("resultArea");
  var statusLine = $("statusLine");
  var toast = $("toast");
  var audio = $("audio");
  var playerCover = $("playerCover");
  var playerTitle = $("playerTitle");
  var playerArtist = $("playerArtist");
  var currentTimeEl = $("currentTime");
  var durationEl = $("duration");
  var progressBar = $("progressBar");
  var progressFill = $("progressFill");
  var playPauseBtn = $("playPauseBtn");
  var playIcon = $("playIcon");
  var downloadBtn = $("downloadBtn");
  var lyricToggle = $("lyricToggle");
  var lyricPanel = $("lyricPanel");
  var lyricScroll = $("lyricScroll");
  var themeBtn = $("themeBtn");

  var searchResults = [];
  var currentLyric = [];
  var currentPlayUrl = null;
  var currentSongName = "";
  var userScrolling = false;
  var scrollResetTimer = null;
  var busy = false;
  var downloading = false;
  var toastTimer = null;
  var dotsTimer = null;

  /* 主题 */
  function isLight() { return document.body.className.indexOf("light") >= 0; }
  themeBtn.onclick = function () {
    document.body.className = isLight() ? "" : "light";
    try { localStorage.setItem(THEME_KEY, isLight() ? "light" : "dark"); } catch (e) {}
  };

  function escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function formatTime(sec) {
    if (isNaN(sec) || sec < 0) sec = 0;
    return pad2(Math.floor(sec / 60)) + ":" + pad2(Math.floor(sec % 60));
  }
  function httpsUrl(u) {
    if (!u) return u;
    return String(u).replace(/^http:\/\//i, "https://");
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 2500);
  }

  function setStatus(text, cls) {
    clearInterval(dotsTimer);
    statusLine.className = "status" + (cls ? " " + cls : "");
    statusLine.textContent = text;
  }
  function setStatusLoading(text) {
    clearInterval(dotsTimer);
    statusLine.className = "status";
    var dots = 0;
    function render() {
      var d = "";
      for (var i = 0; i < dots; i++) d += "…";
      statusLine.innerHTML = '<span class="query-spinner"></span>' + escapeHtml(text) + d;
      dots = (dots + 1) % 4;
    }
    render();
    dotsTimer = setInterval(render, 450);
  }

  function requestJson(params, timeoutMs, onOk, onErr) {
    var qs = [];
    for (var k in params) {
      if (params.hasOwnProperty(k)) qs.push(encodeURIComponent(k) + "=" + encodeURIComponent(params[k]));
    }
    var xhr = new XMLHttpRequest();
    var done = false;
    function fail(msg) { if (!done) { done = true; onErr(msg); } }
    xhr.open("GET", API_BASE + "?" + qs.join("&"), true);
    xhr.timeout = timeoutMs;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || done) return;
      if (xhr.status < 200 || xhr.status >= 300) {
        var detail = "";
        try {
          var j = JSON.parse(xhr.responseText);
          detail = j.msg || j.error || "";
        } catch (e) {}
        fail("请求失败（HTTP " + xhr.status + "）" + (detail ? "：" + detail : ""));
        return;
      }
      var data;
      try { data = JSON.parse(xhr.responseText); }
      catch (e) { fail("接口返回异常，请稍后重试"); return; }
      done = true;
      onOk(data);
    };
    xhr.ontimeout = function () { fail("请求超时，请重试"); };
    xhr.onerror = function () { fail("网络错误，请检查网络后重试"); };
    try { xhr.send(null); }
    catch (e) { fail("请求发送失败，请重试"); }
  }

  function renderResults(list) {
    resultArea.innerHTML = "";
    if (!list || list.length === 0) {
      resultArea.innerHTML = '<div class="empty">没有找到相关歌曲，换个关键词试试</div>';
      return;
    }
    for (var i = 0; i < list.length; i++) {
      (function (song, index) {
        var card = document.createElement("div");
        card.className = "song-card";
        card.setAttribute("data-idx", index);
        var cover = httpsUrl(song.cover) || PLACEHOLDER;
        card.innerHTML =
          '<img class="song-cover" width="56" height="56" src="' + escapeHtml(cover) + '" alt="">' +
          '<div class="song-info">' +
            '<div class="song-name">' + escapeHtml(song.name || "") + "</div>" +
            '<div class="song-artist">' + escapeHtml(song.artists || "未知歌手") + "</div>" +
          "</div>" +
          '<div class="song-play"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></div>';
        var img = card.getElementsByTagName("img")[0];
        if (img) img.onerror = function () { img.onerror = null; img.src = PLACEHOLDER; };
        card.onclick = function () { playSong(song, index); };
        resultArea.appendChild(card);
      })(list[i], i);
    }
  }

  function doSearch(keyword) {
    if (busy) return;
    busy = true;
    searchBtn.disabled = true;
    searchBtn.textContent = "搜索中";
    setStatusLoading("正在搜索「" + keyword + "」");
    var start = new Date().getTime();
    requestJson({ apikey: API_KEY, msg: keyword, type: "json", num: "20" }, 20000, function (data) {
      busy = false;
      searchBtn.disabled = false;
      searchBtn.textContent = "搜索";
      var list = null;
      if (data && data.list) list = data.list;
      else if (data && Object.prototype.toString.call(data) === "[object Array]") list = data;
      if (!list) {
        var msg = (data && data.msg) || "解析失败";
        setStatus(msg, "err");
        resultArea.innerHTML = '<div class="empty">' + escapeHtml(msg) + "</div>";
        return;
      }
      searchResults = list;
      renderResults(list);
      if (!list.length) {
        setStatus("没有找到相关歌曲，换个关键词试试", "err");
        return;
      }
      var secs = ((new Date().getTime() - start) / 1000).toFixed(1);
      setStatus("共 " + list.length + " 首 · 用时 " + secs + " 秒，点一首播放", "ok");
    }, function (msg) {
      busy = false;
      searchBtn.disabled = false;
      searchBtn.textContent = "搜索";
      setStatus(msg, "err");
      resultArea.innerHTML = '<div class="empty">搜索失败，请稍后重试</div>';
    });
  }

  function highlightActive(index) {
    var cards = resultArea.getElementsByTagName("div");
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].className.indexOf("song-card") >= 0) {
        cards[i].className = cards[i].getAttribute("data-idx") === String(index) ? "song-card active" : "song-card";
      }
    }
  }

  function playSong(song, index) {
    if (busy) return;
    busy = true;
    setStatusLoading("正在解析「" + (song.name || "") + "」");
    requestJson({ apikey: API_KEY, mid: song.id, type: "json" }, 20000, function (data) {
      busy = false;
      if (!data || !data.url) {
        setStatus((data && data.msg) || "解析失败，未获取到播放地址", "err");
        return;
      }
      var playUrl = httpsUrl(data.url);
      currentPlayUrl = playUrl;
      currentSongName = data.name || song.name || "歌曲";
      playerTitle.textContent = currentSongName;
      playerArtist.textContent =
        (data.artists && data.artists[0] && data.artists[0].name) || song.artists || "";
      playerCover.src = httpsUrl(data.cover && data.cover.medium) || httpsUrl(song.cover) || PLACEHOLDER;
      currentLyric = parseLyric(data.lyric && data.lyric.text);
      renderLyric();
      audio.src = playUrl;
      var p = audio.play();
      if (p && p.catch) {
        p.catch(function () { setStatus("播放失败，请再点一次歌曲", "err"); });
      }
      setStatus("正在播放「" + currentSongName + "」", "ok");
      highlightActive(index);
    }, function (msg) {
      busy = false;
      setStatus(msg, "err");
    });
  }

  /* 歌词 */
  function parseLyric(text) {
    var lines = [];
    if (!text) return lines;
    var raw = String(text).split("\n");
    for (var i = 0; i < raw.length; i++) {
      var line = raw[i];
      var content = line.replace(/\[[^\]]*\]/g, "").trim();
      var re = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
      var m;
      while ((m = re.exec(line)) !== null) {
        var msStr = (m[3] || "0") + "000";
        var ms = parseInt(msStr.substring(0, 3), 10);
        lines.push({ time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + ms / 1000, text: content });
      }
    }
    lines.sort(function (a, b) { return a.time - b.time; });
    return lines;
  }

  function renderLyric() {
    lyricScroll.innerHTML = "";
    if (currentLyric.length === 0) {
      lyricScroll.innerHTML = '<div class="lyric-line" style="padding-top:40px">暂无歌词</div>';
      return;
    }
    for (var i = 0; i < currentLyric.length; i++) {
      (function (line) {
        var div = document.createElement("div");
        div.className = "lyric-line";
        div.textContent = line.text || "·";
        div.onclick = function () { seekToLyric(line.time); };
        lyricScroll.appendChild(div);
      })(currentLyric[i]);
    }
  }

  function seekToLyric(time) {
    if (!audio.src || !audio.duration) { showToast("请先播放歌曲"); return; }
    clearTimeout(scrollResetTimer);
    userScrolling = false;
    audio.currentTime = Math.min(time, audio.duration - 0.5);
    if (audio.paused) audio.play();
    updateLyric();
  }

  function onUserScroll() {
    clearTimeout(scrollResetTimer);
    userScrolling = true;
    scrollResetTimer = setTimeout(function () {
      userScrolling = false;
      if (lyricPanel.className.indexOf("open") >= 0 && audio.src) updateLyric();
    }, 3000);
  }

  function updateLyric() {
    var t = audio.currentTime;
    var nodes = lyricScroll.childNodes;
    var activeIdx = -1;
    for (var i = 0; i < currentLyric.length; i++) {
      if (t >= currentLyric[i].time) activeIdx = i;
    }
    for (var j = 0; j < nodes.length; j++) {
      if (nodes[j].nodeType === 1) {
        nodes[j].className = j === activeIdx ? "lyric-line active" : "lyric-line";
      }
    }
    if (activeIdx >= 0 && !userScrolling && nodes[activeIdx]) {
      var el = nodes[activeIdx];
      lyricScroll.scrollTop = el.offsetTop - lyricScroll.clientHeight / 2 + el.clientHeight / 2;
    }
  }

  /* 事件 */
  function submitSearch() {
    var kw = searchInput.value.replace(/^\s+|\s+$/g, "");
    if (!kw) {
      setStatus("请输入歌名或歌手后再搜索", "err");
      searchInput.focus();
      return;
    }
    doSearch(kw);
  }
  searchBtn.onclick = submitSearch;
  searchInput.onkeydown = function (e) {
    if (e.key === "Enter" || e.keyCode === 13) submitSearch();
  };

  playPauseBtn.onclick = function () {
    if (!audio.src) { showToast("请先搜索并选择一首歌曲"); return; }
    if (audio.paused) audio.play(); else audio.pause();
  };
  audio.onplay = function () { playIcon.setAttribute("d", "M6 19h4V5H6v14zm8-14v14h4V5h-4z"); };
  audio.onpause = function () { playIcon.setAttribute("d", "M8 5v14l11-7z"); };
  audio.onloadedmetadata = function () { durationEl.textContent = formatTime(audio.duration); };
  audio.ontimeupdate = function () {
    currentTimeEl.textContent = formatTime(audio.currentTime);
    if (audio.duration) {
      progressFill.style.width = (audio.currentTime / audio.duration * 100) + "%";
    }
    if (lyricPanel.className.indexOf("open") >= 0) updateLyric();
  };
  audio.onended = function () {
    playIcon.setAttribute("d", "M8 5v14l11-7z");
    currentTimeEl.textContent = "00:00";
    progressFill.style.width = "0%";
  };
  audio.onerror = function () {
    if (audio.src) setStatus("播放失败，请换一首试试", "err");
  };

  progressBar.onclick = function (e) {
    if (!audio.duration) return;
    var rect = progressBar.getBoundingClientRect();
    var x = (e.clientX !== undefined ? e.clientX : rect.left);
    var ratio = (x - rect.left) / rect.width;
    if (ratio < 0) ratio = 0;
    if (ratio > 1) ratio = 1;
    audio.currentTime = ratio * audio.duration;
  };

  lyricToggle.onclick = function () {
    var open = lyricPanel.className.indexOf("open") >= 0;
    lyricPanel.className = open ? "lyric-panel" : "lyric-panel open";
    lyricToggle.className = open ? "control-btn ghost lyric-btn" : "control-btn ghost lyric-btn active";
    if (!open && audio.src) updateLyric();
  };

  downloadBtn.onclick = function () {
    if (!currentPlayUrl) { showToast("请先选择一首歌曲"); return; }
    if (downloading) return;
    downloading = true;
    downloadBtn.disabled = true;
    setStatusLoading("正在下载「" + currentSongName + "」");
    var xhr = new XMLHttpRequest();
    var done = false;
    function fallback() {
      if (done) return;
      done = true;
      downloading = false;
      downloadBtn.disabled = false;
      window.open(currentPlayUrl, "_blank");
      setStatus("已打开下载直链，若没自动下载请长按链接另存", "ok");
    }
    xhr.open("GET", currentPlayUrl, true);
    xhr.responseType = "blob";
    xhr.timeout = 60000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || done) return;
      if (xhr.status < 200 || xhr.status >= 300 || !xhr.response) { fallback(); return; }
      done = true;
      downloading = false;
      downloadBtn.disabled = false;
      var url = URL.createObjectURL(xhr.response);
      var a = document.createElement("a");
      a.href = url;
      a.download = currentSongName + ".mp3";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      setStatus("开始下载「" + currentSongName + "」", "ok");
    };
    xhr.ontimeout = fallback;
    xhr.onerror = fallback;
    try { xhr.send(null); } catch (e) { fallback(); }
  };

  lyricScroll.addEventListener("wheel", onUserScroll, false);
  lyricScroll.addEventListener("touchmove", onUserScroll, false);
})();
