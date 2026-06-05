const TICKER = "224110.KQ";
let stockChart = null;
let curRange = "1mo";
let curInterval = "1d";

const fmt = n => n == null ? "--" : Number(n).toLocaleString("ko-KR");
const fmtP = n => n == null ? "--" : Number(n).toLocaleString("ko-KR", {maximumFractionDigits:0});
const dir = chg => chg > 0 ? "up" : chg < 0 ? "down" : "flat";
const sign = n => n >= 0 ? "+" : "";

function fmtMkt(n) {
  if (!n) return "--";
  const v = n / 1e8;
  return v >= 10000 ? (v/10000).toFixed(2) + "조" : Math.round(v) + "억";
}

function setEl(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setDir(id, d, classes) {
  const el = document.getElementById(id);
  if (!el) return;
  (classes || ["up","down","flat"]).forEach(c => el.classList.remove(c));
  if (d) el.classList.add(d);
}

async function fetchYF(range, interval) {
  const base = "https://query1.finance.yahoo.com/v8/finance/chart/" + TICKER + "?interval=" + interval + "&range=" + range + "&includePrePost=false";
  const proxy = "https://api.allorigins.win/get?url=" + encodeURIComponent(base);
  let data;
  try {
    const r = await fetch(base, {cache:"no-store"});
    if (!r.ok) throw new Error("direct");
    data = await r.json();
  } catch(e) {
    const r = await fetch(proxy, {cache:"no-store"});
    if (!r.ok) throw new Error("proxy");
    const w = await r.json();
    data = JSON.parse(w.contents);
  }
  return data;
}

async function fetchStockData() {
  const dot = document.getElementById("tsDot");
  if (dot) dot.classList.add("loading");
  try {
    const data = await fetchYF(curRange, curInterval);
    const result = data && data.chart && data.chart.result && data.chart.result[0];
    if (!result) throw new Error("no data");

    const meta = result.meta;
    const price = meta.regularMarketPrice;
    const prev  = meta.previousClose || meta.chartPreviousClose;
    const chg   = price - prev;
    const pct   = (chg / prev) * 100;
    const d     = dir(chg);
    const s     = sign(chg);

    // Ticker strip
    setEl("tsPrice", "\u20a9" + fmtP(price));
    const tsChg = document.getElementById("tsChange");
    if (tsChg) {
      tsChg.textContent = s + fmtP(chg) + " (" + s + pct.toFixed(2) + "%)";
      ["up","down","flat"].forEach(c => tsChg.classList.remove(c));
      tsChg.classList.add(d);
    }
    setEl("tsMeta1", "\u20a9" + fmtP(meta.regularMarketOpen || meta.open));
    setEl("tsMeta2", fmt(meta.regularMarketVolume));
    setEl("tsMeta3", fmtMkt(meta.regularMarketVolume * price));
    const now = new Date();
    setEl("tsTime", now.toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit"}) + " \uac31\uc2e0");
    if (dot) { dot.classList.remove("loading"); }

    // Info panel
    const priceEl = document.getElementById("sipPrice");
    if (priceEl) priceEl.innerHTML = "<span>\u20a9<\/span>" + fmtP(price);
    const chgEl = document.getElementById("sipChg");
    const pctEl = document.getElementById("sipPct");
    if (chgEl) { chgEl.textContent = s + "\u20a9" + fmtP(Math.abs(chg)); ["up","down","flat"].forEach(c => chgEl.classList.remove(c)); chgEl.classList.add(d); }
    if (pctEl) { pctEl.textContent = s + pct.toFixed(2) + "%"; ["up","down","flat"].forEach(c => pctEl.classList.remove(c)); pctEl.classList.add(d); }

    setEl("sipOpen", "\u20a9" + fmtP(meta.regularMarketOpen || meta.open));
    setEl("sipPrev", "\u20a9" + fmtP(prev));
    setEl("sipHigh", "\u20a9" + fmtP(meta.regularMarketDayHigh || meta.dayHigh));
    setEl("sipLow",  "\u20a9" + fmtP(meta.regularMarketDayLow  || meta.dayLow));
    setEl("sipVol",  fmt(meta.regularMarketVolume) + "\uc8fc");
    setEl("sipMkt",  fmtMkt(meta.marketCap || (meta.regularMarketVolume * price)));

    const h52 = meta.fiftyTwoWeekHigh;
    const l52 = meta.fiftyTwoWeekLow;
    setEl("range52High", h52 ? "\u20a9" + fmtP(h52) : "--");
    setEl("range52Low",  l52 ? "\u20a9" + fmtP(l52) : "--");
    if (h52 && l52) {
      const p = ((price - l52) / (h52 - l52)) * 100;
      const fill = document.getElementById("rangeBarFill");
      const dot2 = document.getElementById("rangeBarDot");
      if (fill) fill.style.width = p + "%";
      if (dot2) dot2.style.left  = p + "%";
    }

    const upd = document.getElementById("sipUpdateTime");
    if (upd) upd.textContent = "\ub9c8\uc9c0\ub9c9 \uc5c5\ub370\uc774\ud2b8: " + now.toLocaleString("ko-KR");
    const errEl = document.getElementById("stockError");
    if (errEl) errEl.style.display = "none";

    drawChart(result);
  } catch(e) {
    console.error("Stock error:", e);
    if (dot) dot.classList.add("loading");
    setEl("tsTime", "\ub370\uc774\ud130 \ub85c\ub4dc \uc2e4\ud328");
    const errEl = document.getElementById("stockError");
    if (errEl) errEl.style.display = "block";
    const cl = document.getElementById("chartLoading");
    if (cl) cl.innerHTML = "<span style=\"font-size:0.8rem;color:#6b7194\">\ucc28\ud2b8\ub97c \ubd88\ub7ec\uc62c \uc218 \uc5c6\uc2b5\ub2c8\ub2e4<\/span>";
  }
}

function drawChart(result) {
  const timestamps = result.timestamp;
  const closes = result.indicators && result.indicators.quote && result.indicators.quote[0] && result.indicators.quote[0].close;
  if (!timestamps || !closes) return;

  const labels = timestamps.map(function(ts) {
    const d = new Date(ts * 1000);
    return curInterval === "1d"
      ? (d.getMonth()+1) + "/" + d.getDate()
      : d.getFullYear() + "." + (d.getMonth()+1) + "." + d.getDate();
  });
  const prices = closes.map(v => v == null ? null : Math.round(v));

  const first = prices.find(v => v != null);
  const last  = prices.filter(v => v != null).slice(-1)[0];
  const lineColor = (last >= first) ? "#ff4d4d" : "#00d68f";

  const canvas = document.getElementById("stockChart");
  const loading = document.getElementById("chartLoading");
  if (!canvas) return;
  canvas.style.display = "block";
  if (loading) loading.style.display = "none";

  if (stockChart) stockChart.destroy();

  stockChart = new Chart(canvas, {
    type: "line",
    data: {
      labels: labels,
      datasets: [{
        data: prices,
        borderColor: lineColor,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        backgroundColor: function(ctx) {
          var grad = ctx.chart.ctx.createLinearGradient(0,0,0,ctx.chart.height);
          grad.addColorStop(0, lineColor + "28");
          grad.addColorStop(1, lineColor + "00");
          return grad;
        },
        tension: 0.3,
        spanGaps: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {mode:"index",intersect:false},
      plugins: {
        legend: {display:false},
        tooltip: {
          backgroundColor:"#000",
          titleColor:"rgba(255,255,255,0.4)",
          bodyColor:"#ffffff",
          bodyFont:{size:13,weight:"700",family:"Barlow Condensed"},
          borderColor: lineColor,
          borderWidth: 1,
          padding:10,
          callbacks: {
            label: function(ctx) { return "\u20a9" + (ctx.raw || 0).toLocaleString("ko-KR"); }
          }
        }
      },
      scales: {
        x: {
          grid:{display:false},
          ticks:{color:"#4a5070",font:{size:10},maxTicksLimit:8,maxRotation:0},
          border:{display:false}
        },
        y: {
          position:"right",
          grid:{color:"rgba(255,255,255,0.04)"},
          ticks:{
            color:"#4a5070",
            font:{size:10,family:"Inter"},
            callback: function(v) { return "\u20a9" + v.toLocaleString("ko-KR"); }
          },
          border:{display:false}
        }
      }
    }
  });
}

function changeRange(range, interval, btn) {
  document.querySelectorAll(".scp-tab").forEach(function(t){t.classList.remove("active")});
  btn.classList.add("active");
  curRange = range;
  curInterval = interval;
  const loading = document.getElementById("chartLoading");
  const canvas  = document.getElementById("stockChart");
  if (loading) { loading.style.display = "flex"; loading.innerHTML = "<div class=\"spinner\"><\/div><span>\ucc28\ud2b8 \ub85c\ub529 \uc911...<\/span>"; }
  if (canvas)  canvas.style.display = "none";
  fetchYF(range, interval).then(function(data) {
    const r = data && data.chart && data.chart.result && data.chart.result[0];
    if (r) drawChart(r);
  }).catch(function() {
    if (loading) loading.innerHTML = "<span style=\"font-size:0.8rem;color:#6b7194\">\ucc28\ud2b8\ub97c \ubd88\ub7ec\uc62c \uc218 \uc5c6\uc2b5\ub2c8\ub2e4<\/span>";
  });
}

window.changeRange = changeRange;
window.fetchStockData = fetchStockData;

fetchStockData();
setInterval(fetchStockData, 60000);
