/**
 * BUILDING TECH - 결과 시각화 헬퍼 (Chart.js + 내장 SVG/HTML 폴백)
 */
(function (global) {
  "use strict";

  var activeCharts = {};

  function destroyChart(key) {
    if (activeCharts[key]) {
      try {
        activeCharts[key].destroy();
      } catch (e) {
        // ignore
      }
      delete activeCharts[key];
    }
  }

  function renderDuctSvg(inputs, isCircular, labelText) {
    if (isCircular) {
      return (
        '<div class="duct-diagram-wrap">' +
        '<svg width="160" height="130" viewBox="0 0 160 130" aria-label="원형 덕트 단면도">' +
        '<circle cx="80" cy="60" r="44" fill="#EFF6FF" stroke="#0F294A" stroke-width="3"/>' +
        '<line x1="36" y1="60" x2="124" y2="60" stroke="#2563EB" stroke-width="1.8" stroke-dasharray="4 3"/>' +
        '<circle cx="36" cy="60" r="2.5" fill="#2563EB"/><circle cx="124" cy="60" r="2.5" fill="#2563EB"/>' +
        '<text x="80" y="54" text-anchor="middle" font-size="12" font-weight="700" fill="#0F294A">Ø ' + inputs.diameterMm + ' mm</text>' +
        '<text x="80" y="122" text-anchor="middle" font-size="11" fill="#475569">' + labelText + '</text>' +
        "</svg>" +
        "</div>"
      );
    }

    var w = inputs.widthMm || inputs.rectWidthMm || 500;
    var h = inputs.heightMm || inputs.rectHeightMm || 400;
    var ratio = h > 0 ? w / h : 1;
    var drawW = 100;
    var drawH = 74;
    if (ratio >= 1) {
      drawW = 110;
      drawH = Math.max(36, Math.min(84, Math.round(110 / ratio)));
    } else {
      drawH = 84;
      drawW = Math.max(40, Math.min(110, Math.round(84 * ratio)));
    }
    var x = Math.round((160 - drawW) / 2);
    var y = Math.round((106 - drawH) / 2);

    return (
      '<div class="duct-diagram-wrap">' +
      '<svg width="190" height="132" viewBox="0 0 160 132" aria-label="사각 덕트 단면도">' +
      '<rect x="' + x + '" y="' + y + '" width="' + drawW + '" height="' + drawH + '" rx="3" fill="#EFF6FF" stroke="#0F294A" stroke-width="3"/>' +
      '<text x="80" y="' + (y - 6) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#0F294A">W: ' + w + ' mm</text>' +
      '<text x="80" y="' + (y + drawH / 2 + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#2563EB">H: ' + h + ' mm</text>' +
      '<text x="80" y="124" text-anchor="middle" font-size="11" fill="#475569">' + labelText + '</text>' +
      "</svg>" +
      "</div>"
    );
  }

  function renderFallbackBars(items, unit) {
    var maxVal = 0;
    items.forEach(function (it) {
      if (it.value > maxVal) maxVal = it.value;
    });

    var html = '<div class="fallback-bars">';
    items.forEach(function (it) {
      var widthPct = maxVal > 0 ? Math.max(4, Math.round((it.value / maxVal) * 100)) : 0;
      var ratioText = typeof it.ratio === "number" ? " (" + it.ratio.toFixed(1) + "%)" : "";
      html +=
        '<div class="fallback-bar-row">' +
        '<div class="fallback-bar-meta"><span>' + it.label + "</span><span>" + global.BuildingTechCalc.formatNumber(it.value, 2) + " " + unit + ratioText + "</span></div>" +
        '<div class="fallback-bar-track"><div class="fallback-bar-fill" style="width:' + widthPct + "%;background:" + it.color + '"></div></div>' +
        "</div>";
    });
    html += "</div>";
    return html;
  }

  function renderPumpHeadChart(canvasId, fallbackContainerId, result) {
    destroyChart("pump-head");
    var items = result.outputs.breakdown;
    var fallbackEl = document.getElementById(fallbackContainerId);
    var canvas = document.getElementById(canvasId);

    if (typeof global.Chart !== "function" || !canvas) {
      if (canvas && canvas.parentElement) canvas.parentElement.style.display = "none";
      if (fallbackEl) fallbackEl.innerHTML = "";
      return;
    }

    if (fallbackEl) fallbackEl.innerHTML = "";
    var ctx = canvas.getContext("2d");
    activeCharts["pump-head"] = new global.Chart(ctx, {
      type: "bar",
      data: {
        labels: items.map(function (i) { return i.label; }),
        datasets: [
          {
            label: "수두 (m)",
            data: items.map(function (i) { return Number(i.value.toFixed(2)); }),
            backgroundColor: items.map(function (i) { return i.color; }),
            borderRadius: 5
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctxItem) {
                var idx = ctxItem.dataIndex;
                var row = items[idx];
                return row.value.toFixed(2) + " m (" + row.ratio.toFixed(1) + "%)";
              }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            title: { display: true, text: "수두 (m)" }
          }
        }
      }
    });
  }

  function renderVentilationChart(canvasId, fallbackContainerId, result) {
    destroyChart("ventilation");
    var vol = result.outputs.roomVolume;
    var req = result.outputs.requiredVentilation;
    var items = [
      { label: "실내 체적 (1회 환기 기준)", value: vol, color: "#64748b" },
      { label: "시간당 필요 환기량 (" + result.outputs.ach + "회/h)", value: req, color: "#2563eb" }
    ];

    var fallbackEl = document.getElementById(fallbackContainerId);
    var canvas = document.getElementById(canvasId);

    if (typeof global.Chart !== "function" || !canvas) {
      if (canvas && canvas.parentElement) canvas.parentElement.style.display = "none";
      if (fallbackEl) fallbackEl.innerHTML = renderFallbackBars(items, "m³");
      return;
    }

    if (fallbackEl) fallbackEl.innerHTML = "";
    var ctx = canvas.getContext("2d");
    activeCharts["ventilation"] = new global.Chart(ctx, {
      type: "bar",
      data: {
        labels: ["실내 체적 (m³)", "필요 환기량 (m³/h)"],
        datasets: [
          {
            label: "체적 및 풍량 비교",
            data: [Number(vol.toFixed(2)), Number(req.toFixed(2))],
            backgroundColor: ["#0F294A", "#2563EB"],
            borderRadius: 6,
            maxBarThickness: 56
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: { beginAtZero: true }
        }
      }
    });
  }

  global.BuildingTechCharts = {
    renderDuctSvg: renderDuctSvg,
    renderPumpHeadChart: renderPumpHeadChart,
    renderVentilationChart: renderVentilationChart
  };
})(window);
