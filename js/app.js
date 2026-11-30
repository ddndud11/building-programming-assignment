/**
 * BUILDING TECH - 건축설비 스마트 계산기 UI 컨트롤러
 */
(function (global) {
  "use strict";

  var Calc = global.BuildingTechCalc;
  var Store = global.BuildingTechStorage;
  var Charts = global.BuildingTechCharts;

  var state = {
    currentView: "dashboard",
    historyFilter: "all",
    lastResults: {}
  };

  var EMPTY_RESULT_HTML = {
    "duct-airflow": '<div class="result-empty"><div class="empty-icon" aria-hidden="true">💨</div><h3>계산 결과가 여기에 표시됩니다</h3><p>좌측에 풍속과 덕트 가로·세로 치수를 입력한 뒤 <strong>[계산 실행]</strong> 버튼을 누르세요.</p></div>',
    "duct-area": '<div class="result-empty"><div class="empty-icon" aria-hidden="true">📐</div><h3>계산 결과가 여기에 표시됩니다</h3><p>덕트 형태를 선택하고 치수를 입력한 뒤 <strong>[계산 실행]</strong> 버튼을 누르세요.</p></div>',
    "ventilation": '<div class="result-empty"><div class="empty-icon" aria-hidden="true">🌀</div><h3>계산 결과가 여기에 표시됩니다</h3><p>실내 크기(가로·세로·높이)와 시간당 환기 횟수를 입력한 뒤 <strong>[계산 실행]</strong> 버튼을 누르세요.</p></div>',
    "pump-head": '<div class="result-empty"><div class="empty-icon" aria-hidden="true">⚙️</div><h3>계산 결과가 여기에 표시됩니다</h3><p>각 수두 항목을 입력한 뒤 <strong>[계산 실행]</strong> 버튼을 누르세요.</p></div>'
  };

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, variant) {
    var container = document.getElementById("toastContainer");
    if (!container) return;
    var el = document.createElement("div");
    el.className = "toast" + (variant ? " toast-" + variant : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2800);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  /* ==================== 네비게이션 ==================== */
  function navigateTo(viewName) {
    var validViews = ["dashboard", "duct-airflow", "duct-area", "ventilation", "pump-head", "history"];
    if (validViews.indexOf(viewName) === -1) viewName = "dashboard";

    state.currentView = viewName;

    document.querySelectorAll(".view-section").forEach(function (sec) {
      sec.classList.toggle("active", sec.id === "view-" + viewName);
    });

    document.querySelectorAll(".main-nav .nav-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-nav") === viewName);
    });

    // 모바일 메뉴 닫기
    var nav = document.getElementById("mainNav");
    var menuBtn = document.getElementById("mobileMenuBtn");
    if (nav && nav.classList.contains("open")) {
      nav.classList.remove("open");
      if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
    }

    if (global.location.hash !== "#" + viewName) {
      try {
        history.replaceState(null, "", "#" + viewName);
      } catch (e) {
        // ignore on restricted contexts
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /* ==================== 오류 초기화 및 표시 ==================== */
  function clearFormErrors(calcType) {
    var form = document.getElementById("form-" + calcType);
    if (!form) return;
    form.querySelectorAll(".input-invalid").forEach(function (el) {
      el.classList.remove("input-invalid");
    });
    form.querySelectorAll(".field-error").forEach(function (el) {
      el.textContent = "";
    });
    var banner = document.getElementById("banner-" + calcType);
    if (banner) {
      banner.hidden = true;
      banner.textContent = "";
    }
  }

  function showFormErrors(calcType, fieldMap, errors, bannerMsg) {
    Object.keys(errors).forEach(function (key) {
      var cfg = fieldMap[key];
      if (!cfg) return;
      var inputEl = document.getElementById(cfg.inputId);
      var errEl = document.getElementById(cfg.errId);
      if (inputEl) inputEl.classList.add("input-invalid");
      if (errEl) errEl.textContent = errors[key];
    });

    var banner = document.getElementById("banner-" + calcType);
    if (banner && bannerMsg) {
      banner.textContent = bannerMsg;
      banner.hidden = false;
    }
  }

  /* ==================== 덕트 형태 토글 ==================== */
  function syncDuctAreaShapeUI(shape) {
    var isRect = shape === "rectangular";
    var circGroup = document.getElementById("group-circular");
    var rectGroup = document.getElementById("group-rectangular");
    var preview = document.getElementById("da-shape-formula-preview");

    if (circGroup) circGroup.hidden = isRect;
    if (rectGroup) rectGroup.hidden = !isRect;

    if (preview) {
      preview.innerHTML =
        '<span class="formula-label">적용 공식</span>' +
        "<code>" +
        (isRect ? "사각형: A = (W / 1,000) × (H / 1,000)" : "원형: A = π × (D / 1,000)² / 4") +
        "</code>";
    }
    clearFormErrors("duct-area");
  }

  /* ==================== 결과 패널 렌더링 ==================== */
  function buildKvItems(result) {
    var items = [];
    if (result.type === "duct-airflow") {
      items.push({ k: "입력 풍속 (V)", v: Calc.formatNumber(result.inputs.velocity, 2) + " m/s", out: false });
      items.push({ k: "덕트 규격 (W × H)", v: Calc.formatNumber(result.inputs.widthMm, 0) + " × " + Calc.formatNumber(result.inputs.heightMm, 0) + " mm", out: false });
      items.push({ k: "덕트 단면적 (A)", v: Calc.formatFixed(result.outputs.areaM2, 4) + " m²", out: true });
      items.push({ k: "계산 풍량 (Q)", v: Calc.formatNumber(result.outputs.airflowM3h, 2) + " m³/h", out: true });
    } else if (result.type === "duct-area") {
      items.push({ k: "덕트 형태", v: result.outputs.shapeLabel, out: false });
      if (result.inputs.shape === "circular") {
        items.push({ k: "입력 직경 (D)", v: Calc.formatNumber(result.inputs.diameterMm, 0) + " mm", out: false });
      } else {
        items.push({ k: "입력 치수 (W × H)", v: Calc.formatNumber(result.inputs.rectWidthMm, 0) + " × " + Calc.formatNumber(result.inputs.rectHeightMm, 0) + " mm", out: false });
      }
      items.push({ k: "덕트 단면적 (m²)", v: Calc.formatFixed(result.outputs.areaM2, 4) + " m²", out: true });
      items.push({ k: "단면적 (cm²)", v: Calc.formatNumber(result.outputs.areaCm2, 2) + " cm²", out: true });
    } else if (result.type === "ventilation") {
      items.push({ k: "실내 크기 (L×W×H)", v: Calc.formatNumber(result.inputs.length, 2) + " × " + Calc.formatNumber(result.inputs.width, 2) + " × " + Calc.formatNumber(result.inputs.height, 2) + " m", out: false });
      items.push({ k: "시간당 환기 횟수", v: Calc.formatNumber(result.inputs.ach, 2) + " 회/h", out: false });
      items.push({ k: "실내 체적 (V)", v: Calc.formatNumber(result.outputs.roomVolume, 2) + " m³", out: true });
      items.push({ k: "필요 환기량 (Q)", v: Calc.formatNumber(result.outputs.requiredVentilation, 2) + " m³/h", out: true });
    } else if (result.type === "pump-head") {
      items.push({ k: "정수두 (H_s)", v: Calc.formatNumber(result.inputs.staticHead, 2) + " m", out: false });
      items.push({ k: "배관 마찰 손실 수두 (H_f)", v: Calc.formatNumber(result.inputs.frictionLoss, 2) + " m", out: false });
      items.push({ k: "국부 손실 수두 (H_l)", v: Calc.formatNumber(result.inputs.localLoss, 2) + " m", out: false });
      items.push({ k: "압력수두 (H_p)", v: Calc.formatNumber(result.inputs.pressureHead, 2) + " m", out: false });
      items.push({ k: "총 필요 양정 (H)", v: Calc.formatNumber(result.outputs.totalHead, 2) + " m", out: true });
    }
    return items;
  }

  function renderResultCard(result, isSavedNow) {
    var container = document.getElementById("result-" + result.type);
    if (!container) return;

    state.lastResults[result.type] = result;
    var nowStr = Store.formatTimestamp(new Date().toISOString());

    var subHtml = result.subMetrics
      .map(function (m) {
        return "<span>" + escapeHtml(m.label) + ": <strong>" + escapeHtml(m.value) + "</strong></span>";
      })
      .join("");

    var kvHtml = buildKvItems(result)
      .map(function (row) {
        return (
          '<div class="kv-item' + (row.out ? " is-output" : "") + '">' +
          '<span class="kv-key">' + escapeHtml(row.k) + "</span>" +
          '<span class="kv-val">' + escapeHtml(row.v) + "</span>" +
          "</div>"
        );
      })
      .join("");

    var formulaHtml = result.formulas
      .map(function (f) { return "<div>" + escapeHtml(f) + "</div>"; })
      .join("");

    var stepsHtml = result.steps
      .map(function (step, idx) {
        return (
          '<li class="step-item">' +
          '<span class="step-num">' + (idx + 1) + "</span>" +
          '<div class="step-body">' +
          "<strong>" + escapeHtml(step.title) + "</strong>" +
          "<code>" + escapeHtml(step.detail) + "</code>" +
          "</div>" +
          "</li>"
        );
      })
      .join("");

    var statusBadgeHtml = result.statusBadge
      ? '<span class="status-badge tone-' + escapeHtml(result.statusBadge.tone) + '">' + escapeHtml(result.statusBadge.text) + "</span>"
      : "";

    var progressHtml = "";
    if (Array.isArray(result.progressBars) && result.progressBars.length > 0) {
      progressHtml =
        '<div class="progress-card-group">' +
        result.progressBars
          .map(function (bar) {
            var pct = Math.max(0, Math.min(100, bar.percent || 0));
            return (
              '<div class="progress-row">' +
              '<div class="progress-meta">' +
              "<span>" + escapeHtml(bar.label) + ' <span class="progress-pill">' + escapeHtml(bar.pill) + "</span></span>" +
              "<span>" + escapeHtml(bar.valueText) + "</span>" +
              "</div>" +
              '<div class="progress-track"><div class="progress-fill" style="width:' + pct.toFixed(1) + "%;background:" + escapeHtml(bar.color) + '"></div></div>' +
              "</div>"
            );
          })
          .join("") +
        "</div>";
    }

    var pumpStackedHtml = "";
    if (result.type === "pump-head" && result.outputs && Array.isArray(result.outputs.breakdown)) {
      var segmentsHtml = result.outputs.breakdown
        .map(function (item) {
          return '<div class="stacked-segment" style="width:' + item.ratio.toFixed(2) + "%;background:" + item.color + '" title="' + escapeHtml(item.label + ": " + item.ratio.toFixed(1) + "%") + '"></div>';
        })
        .join("");
      var legendHtml = result.outputs.breakdown
        .map(function (item) {
          return '<span class="legend-item"><span class="legend-dot" style="background:' + item.color + '"></span>' + escapeHtml(item.label) + " " + item.ratio.toFixed(1) + "%</span>";
        })
        .join("");
      var itemBarsHtml = result.outputs.breakdown
        .map(function (item) {
          return (
            '<div class="progress-row">' +
            '<div class="progress-meta">' +
            "<span>" + escapeHtml(item.label) + ' <span class="progress-pill">' + item.ratio.toFixed(1) + "%</span></span>" +
            "<span>" + Calc.formatNumber(item.value, 2) + " m</span>" +
            "</div>" +
            '<div class="progress-track"><div class="progress-fill" style="width:' + Math.max(0, Math.min(100, item.ratio)).toFixed(1) + "%;background:" + item.color + '"></div></div>' +
            "</div>"
          );
        })
        .join("");
      pumpStackedHtml =
        '<div style="margin-top:14px;">' +
        '<div class="stacked-bar" aria-label="양정 항목 누적 비율 바">' + segmentsHtml + "</div>" +
        '<div class="stacked-legend">' + legendHtml + "</div>" +
        '<div class="progress-card-group">' + itemBarsHtml + "</div>" +
        "</div>";
    }

    var visualSectionHtml = "";
    if (result.type === "duct-airflow") {
      visualSectionHtml =
        '<div class="result-section">' +
        '<h3 class="result-section-title">덕트 단면 및 유동 지표</h3>' +
        '<div class="visual-box">' +
        Charts.renderDuctSvg(result.inputs, false, "단면적 " + Calc.formatFixed(result.outputs.areaM2, 4) + " m² · 풍속 " + Calc.formatNumber(result.inputs.velocity, 2) + " m/s") +
        progressHtml +
        "</div>" +
        "</div>";
    } else if (result.type === "duct-area") {
      visualSectionHtml =
        '<div class="result-section">' +
        '<h3 class="result-section-title">덕트 단면 형상 및 규모 지표</h3>' +
        '<div class="visual-box">' +
        Charts.renderDuctSvg(result.inputs, result.inputs.shape === "circular", "단면적 A = " + Calc.formatFixed(result.outputs.areaM2, 4) + " m²") +
        progressHtml +
        "</div>" +
        "</div>";
    } else if (result.type === "ventilation") {
      visualSectionHtml =
        '<div class="result-section">' +
        '<h3 class="result-section-title">실내 체적 대비 필요 환기량 시각화</h3>' +
        '<div class="visual-box">' +
        '<div class="chart-canvas-wrap"><canvas id="chart-ventilation"></canvas></div>' +
        '<div id="fallback-ventilation"></div>' +
        progressHtml +
        "</div>" +
        "</div>";
    } else if (result.type === "pump-head") {
      visualSectionHtml =
        '<div class="result-section">' +
        '<h3 class="result-section-title">양정 항목별 구성 비율 및 게이지</h3>' +
        '<div class="visual-box">' +
        '<div class="chart-canvas-wrap"><canvas id="chart-pump-head"></canvas></div>' +
        '<div id="fallback-pump-head"></div>' +
        pumpStackedHtml +
        "</div>" +
        "</div>";
    }

    var disclaimerHtml = result.disclaimer
      ? '<div class="result-section"><div class="notice-box" role="note">' + escapeHtml(result.disclaimer) + "</div></div>"
      : "";

    var memoBanner = result.memo
      ? '<div class="result-section"><div class="kv-item"><span class="kv-key">계산 메모</span><span class="kv-val">' + escapeHtml(result.memo) + "</span></div></div>"
      : "";

    container.innerHTML =
      '<div class="result-hero">' +
      '<div class="result-hero-top">' +
      '<span class="result-hero-label">' + escapeHtml(result.primaryDisplay.label) + "</span>" +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      statusBadgeHtml +
      '<span class="result-timestamp">' + escapeHtml(nowStr) + "</span>" +
      "</div>" +
      "</div>" +
      '<div class="result-main-value">' +
      '<span class="result-big-num">' + escapeHtml(result.primaryDisplay.value) + "</span>" +
      '<span class="result-unit">' + escapeHtml(result.primaryDisplay.unit) + "</span>" +
      "</div>" +
      '<div class="result-sub-metrics">' + subHtml + "</div>" +
      "</div>" +
      '<div class="result-actions-bar">' +
      '<button type="button" class="btn btn-accent btn-sm" data-save-result="' + result.type + '">' +
      (isSavedNow ? "✓ 이력에 저장됨 (추가 저장)" : "이력에 저장") +
      "</button>" +
      '<button type="button" class="btn btn-secondary btn-sm" data-copy-result="' + result.type + '">결과 복사</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-print-result="' + result.type + '">인쇄</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-reset="' + result.type + '">초기화</button>' +
      "</div>" +
      memoBanner +
      '<div class="result-section">' +
      '<h3 class="result-section-title">입력값 및 계산 결과 구분</h3>' +
      '<div class="kv-grid">' + kvHtml + "</div>" +
      "</div>" +
      '<div class="result-section">' +
      '<h3 class="result-section-title">계산 공식</h3>' +
      '<div class="formula-box">' + formulaHtml + "</div>" +
      "</div>" +
      '<div class="result-section">' +
      '<h3 class="result-section-title">계산 과정 상세 보기</h3>' +
      '<ol class="steps-list">' + stepsHtml + "</ol>" +
      "</div>" +
      visualSectionHtml +
      disclaimerHtml;

    if (result.type === "pump-head") {
      Charts.renderPumpHeadChart("chart-pump-head", "fallback-pump-head", result);
    } else if (result.type === "ventilation") {
      Charts.renderVentilationChart("chart-ventilation", "fallback-ventilation", result);
    }
  }

  /* ==================== 계산 실행 핸들러 ==================== */
  function runDuctAirflow(saveOverride) {
    clearFormErrors("duct-airflow");
    var input = {
      velocity: document.getElementById("da-velocity").value,
      width: document.getElementById("da-width").value,
      height: document.getElementById("da-height").value,
      memo: document.getElementById("da-memo").value
    };
    var res = Calc.calculateDuctAirflow(input);
    if (!res.ok) {
      showFormErrors(
        "duct-airflow",
        {
          velocity: { inputId: "da-velocity", errId: "err-da-velocity" },
          width: { inputId: "da-width", errId: "err-da-width" },
          height: { inputId: "da-height", errId: "err-da-height" }
        },
        res.errors,
        res.message
      );
      return false;
    }
    var shouldSave = saveOverride !== undefined ? saveOverride : Store.getAutoSave();
    if (shouldSave) {
      Store.saveHistoryItem(res);
      refreshHistoryUI();
    }
    renderResultCard(res, shouldSave);
    return true;
  }

  function runDuctArea(saveOverride) {
    clearFormErrors("duct-area");
    var checkedShape = document.querySelector('#form-duct-area input[name="shape"]:checked');
    var shape = checkedShape ? checkedShape.value : "circular";
    var input = {
      shape: shape,
      diameter: document.getElementById("area-diameter").value,
      rectWidth: document.getElementById("area-width").value,
      rectHeight: document.getElementById("area-height").value,
      memo: document.getElementById("area-memo").value
    };
    var res = Calc.calculateDuctArea(input);
    if (!res.ok) {
      showFormErrors(
        "duct-area",
        {
          diameter: { inputId: "area-diameter", errId: "err-area-diameter" },
          rectWidth: { inputId: "area-width", errId: "err-area-width" },
          rectHeight: { inputId: "area-height", errId: "err-area-height" }
        },
        res.errors,
        res.message
      );
      return false;
    }
    var shouldSave = saveOverride !== undefined ? saveOverride : Store.getAutoSave();
    if (shouldSave) {
      Store.saveHistoryItem(res);
      refreshHistoryUI();
    }
    renderResultCard(res, shouldSave);
    return true;
  }

  function runVentilation(saveOverride) {
    clearFormErrors("ventilation");
    var input = {
      length: document.getElementById("vent-length").value,
      width: document.getElementById("vent-width").value,
      height: document.getElementById("vent-height").value,
      ach: document.getElementById("vent-ach").value,
      memo: document.getElementById("vent-memo").value
    };
    var res = Calc.calculateVentilation(input);
    if (!res.ok) {
      showFormErrors(
        "ventilation",
        {
          length: { inputId: "vent-length", errId: "err-vent-length" },
          width: { inputId: "vent-width", errId: "err-vent-width" },
          height: { inputId: "vent-height", errId: "err-vent-height" },
          ach: { inputId: "vent-ach", errId: "err-vent-ach" }
        },
        res.errors,
        res.message
      );
      return false;
    }
    var shouldSave = saveOverride !== undefined ? saveOverride : Store.getAutoSave();
    if (shouldSave) {
      Store.saveHistoryItem(res);
      refreshHistoryUI();
    }
    renderResultCard(res, shouldSave);
    return true;
  }

  function runPumpHead(saveOverride) {
    clearFormErrors("pump-head");
    var input = {
      staticHead: document.getElementById("ph-static").value,
      frictionLoss: document.getElementById("ph-friction").value,
      localLoss: document.getElementById("ph-local").value,
      pressureHead: document.getElementById("ph-pressure").value,
      memo: document.getElementById("ph-memo").value
    };
    var res = Calc.calculatePumpHead(input);
    if (!res.ok) {
      showFormErrors(
        "pump-head",
        {
          staticHead: { inputId: "ph-static", errId: "err-ph-static" },
          frictionLoss: { inputId: "ph-friction", errId: "err-ph-friction" },
          localLoss: { inputId: "ph-local", errId: "err-ph-local" },
          pressureHead: { inputId: "ph-pressure", errId: "err-ph-pressure" }
        },
        res.errors,
        res.message
      );
      return false;
    }
    var shouldSave = saveOverride !== undefined ? saveOverride : Store.getAutoSave();
    if (shouldSave) {
      Store.saveHistoryItem(res);
      refreshHistoryUI();
    }
    renderResultCard(res, shouldSave);
    return true;
  }

  /* ==================== 초기화 & 예제 채우기 ==================== */
  function resetCalculator(calcType) {
    var form = document.getElementById("form-" + calcType);
    if (form) form.reset();
    if (calcType === "duct-area") {
      syncDuctAreaShapeUI("circular");
    }
    clearFormErrors(calcType);
    delete state.lastResults[calcType];
    var resBox = document.getElementById("result-" + calcType);
    if (resBox && EMPTY_RESULT_HTML[calcType]) {
      resBox.innerHTML = EMPTY_RESULT_HTML[calcType];
    }
    showToast("입력값과 결과를 초기화했습니다.");
  }

  function fillSample(calcType) {
    var sample = Calc.CALC_META[calcType] && Calc.CALC_META[calcType].sample;
    if (!sample) return;
    clearFormErrors(calcType);

    if (calcType === "duct-airflow") {
      document.getElementById("da-velocity").value = sample.velocity;
      document.getElementById("da-width").value = sample.width;
      document.getElementById("da-height").value = sample.height;
      document.getElementById("da-memo").value = sample.memo;
    } else if (calcType === "duct-area") {
      var radio = document.querySelector('#form-duct-area input[name="shape"][value="' + sample.shape + '"]');
      if (radio) radio.checked = true;
      syncDuctAreaShapeUI(sample.shape);
      document.getElementById("area-diameter").value = sample.diameter;
      document.getElementById("area-width").value = sample.rectWidth;
      document.getElementById("area-height").value = sample.rectHeight;
      document.getElementById("area-memo").value = sample.memo;
    } else if (calcType === "ventilation") {
      document.getElementById("vent-length").value = sample.length;
      document.getElementById("vent-width").value = sample.width;
      document.getElementById("vent-height").value = sample.height;
      document.getElementById("vent-ach").value = sample.ach;
      document.getElementById("vent-memo").value = sample.memo;
    } else if (calcType === "pump-head") {
      document.getElementById("ph-static").value = sample.staticHead;
      document.getElementById("ph-friction").value = sample.frictionLoss;
      document.getElementById("ph-local").value = sample.localLoss;
      document.getElementById("ph-pressure").value = sample.pressureHead;
      document.getElementById("ph-memo").value = sample.memo;
    }
    showToast("검증 예제 값을 입력했습니다.");
  }

  /* ==================== 이력 렌더링 및 복원 ==================== */
  function createHistoryCardHtml(item) {
    var meta = Calc.CALC_META[item.type] || { shortName: item.title };
    var memoHtml = item.memo ? '<div class="history-memo">' + escapeHtml(item.memo) + "</div>" : "";
    return (
      '<article class="history-item" data-history-id="' + escapeHtml(item.id) + '">' +
      '<div class="history-item-top">' +
      '<span class="module-tag">' + escapeHtml(meta.shortName) + "</span>" +
      '<span class="history-time">' + escapeHtml(Store.formatTimestamp(item.createdAt)) + "</span>" +
      "</div>" +
      memoHtml +
      '<div class="history-summary">' +
      '<span class="history-inputs">' + escapeHtml(item.summaryInputsText) + "</span>" +
      '<span class="history-output">' + escapeHtml(item.summaryOutputText) + "</span>" +
      "</div>" +
      '<div class="history-item-actions">' +
      '<button type="button" class="btn btn-secondary btn-xs" data-restore-history="' + escapeHtml(item.id) + '">불러오기</button>' +
      '<button type="button" class="btn btn-danger-outline btn-xs" data-delete-history="' + escapeHtml(item.id) + '">삭제</button>' +
      "</div>" +
      "</article>"
    );
  }

  function refreshHistoryUI() {
    var all = Store.getHistory();
    var navBadge = document.getElementById("navHistoryCount");
    var dashBadge = document.getElementById("dashHistoryCount");
    if (navBadge) navBadge.textContent = String(all.length);
    if (dashBadge) dashBadge.textContent = all.length + "건";

    // 대시보드 최근 이력 (최대 6건)
    var dashContainer = document.getElementById("dashRecentHistory");
    if (dashContainer) {
      if (all.length === 0) {
        dashContainer.innerHTML =
          '<div class="history-empty-card"><p>아직 저장된 계산 이력이 없습니다. 위 계산기에서 공학 계산을 실행해 보세요.</p></div>';
      } else {
        dashContainer.innerHTML = all.slice(0, 6).map(createHistoryCardHtml).join("");
      }
    }

    // 전체 이력 페이지
    var fullContainer = document.getElementById("fullHistoryList");
    if (fullContainer) {
      var filtered = state.historyFilter === "all"
        ? all
        : all.filter(function (i) { return i.type === state.historyFilter; });

      if (filtered.length === 0) {
        fullContainer.innerHTML =
          '<div class="history-empty-card"><p>표시할 계산 이력이 없습니다.</p></div>';
      } else {
        fullContainer.innerHTML = filtered.map(createHistoryCardHtml).join("");
      }
    }
  }

  function restoreHistoryItem(id) {
    var item = Store.getHistory().find(function (row) { return row.id === id; });
    if (!item) return;

    var inp = item.inputs || {};
    if (item.type === "duct-airflow") {
      document.getElementById("da-velocity").value = inp.velocity;
      document.getElementById("da-width").value = inp.widthMm;
      document.getElementById("da-height").value = inp.heightMm;
      document.getElementById("da-memo").value = item.memo || "";
      navigateTo("duct-airflow");
      runDuctAirflow(false);
    } else if (item.type === "duct-area") {
      var shape = inp.shape === "rectangular" ? "rectangular" : "circular";
      var radio = document.querySelector('#form-duct-area input[name="shape"][value="' + shape + '"]');
      if (radio) radio.checked = true;
      syncDuctAreaShapeUI(shape);
      if (shape === "circular") {
        document.getElementById("area-diameter").value = inp.diameterMm;
      } else {
        document.getElementById("area-width").value = inp.rectWidthMm;
        document.getElementById("area-height").value = inp.rectHeightMm;
      }
      document.getElementById("area-memo").value = item.memo || "";
      navigateTo("duct-area");
      runDuctArea(false);
    } else if (item.type === "ventilation") {
      document.getElementById("vent-length").value = inp.length;
      document.getElementById("vent-width").value = inp.width;
      document.getElementById("vent-height").value = inp.height;
      document.getElementById("vent-ach").value = inp.ach;
      document.getElementById("vent-memo").value = item.memo || "";
      navigateTo("ventilation");
      runVentilation(false);
    } else if (item.type === "pump-head") {
      document.getElementById("ph-static").value = inp.staticHead;
      document.getElementById("ph-friction").value = inp.frictionLoss;
      document.getElementById("ph-local").value = inp.localLoss;
      document.getElementById("ph-pressure").value = inp.pressureHead;
      document.getElementById("ph-memo").value = item.memo || "";
      navigateTo("pump-head");
      runPumpHead(false);
    }
    showToast("저장된 계산 내역을 불러왔습니다.");
  }

  /* ==================== 이벤트 바인딩 ==================== */
  function init() {
    // 네비게이션 클릭 위임
    document.addEventListener("click", function (e) {
      var navTarget = e.target.closest("[data-nav]");
      if (navTarget) {
        e.preventDefault();
        navigateTo(navTarget.getAttribute("data-nav"));
        return;
      }

      var sampleBtn = e.target.closest("[data-sample]");
      if (sampleBtn) {
        fillSample(sampleBtn.getAttribute("data-sample"));
        return;
      }

      var resetBtn = e.target.closest("[data-reset]");
      if (resetBtn) {
        resetCalculator(resetBtn.getAttribute("data-reset"));
        return;
      }

      var saveBtn = e.target.closest("[data-save-result]");
      if (saveBtn) {
        var cType = saveBtn.getAttribute("data-save-result");
        var res = state.lastResults[cType];
        if (res) {
          Store.saveHistoryItem(res);
          refreshHistoryUI();
          saveBtn.textContent = "✓ 이력에 저장됨 (추가 저장)";
          showToast("계산 결과를 LocalStorage에 저장했습니다.", "success");
        }
        return;
      }

      var copyBtn = e.target.closest("[data-copy-result]");
      if (copyBtn) {
        var copyType = copyBtn.getAttribute("data-copy-result");
        var copyRes = state.lastResults[copyType];
        if (copyRes) {
          copyToClipboard(Calc.buildCopyText(copyRes)).then(function (ok) {
            if (ok) {
              showToast("계산 결과를 클립보드에 복사했습니다.", "success");
            } else {
              showToast("복사에 실패했습니다. 직접 선택해 복사해주세요.", "error");
            }
          });
        }
        return;
      }

      var printBtn = e.target.closest("[data-print-result]");
      if (printBtn) {
        global.print();
        return;
      }

      var delBtn = e.target.closest("[data-delete-history]");
      if (delBtn) {
        Store.deleteHistoryItem(delBtn.getAttribute("data-delete-history"));
        refreshHistoryUI();
        showToast("해당 계산 이력을 삭제했습니다.");
        return;
      }

      var restoreBtn = e.target.closest("[data-restore-history]");
      if (restoreBtn) {
        restoreHistoryItem(restoreBtn.getAttribute("data-restore-history"));
        return;
      }

      var filterBtn = e.target.closest(".filter-btn[data-filter]");
      if (filterBtn) {
        state.historyFilter = filterBtn.getAttribute("data-filter");
        document.querySelectorAll(".filter-btn").forEach(function (b) {
          b.classList.toggle("active", b === filterBtn);
        });
        refreshHistoryUI();
      }
    });

    // 모바일 메뉴 토글
    var mobileBtn = document.getElementById("mobileMenuBtn");
    var mainNav = document.getElementById("mainNav");
    if (mobileBtn && mainNav) {
      mobileBtn.addEventListener("click", function () {
        var open = mainNav.classList.toggle("open");
        mobileBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }

    // 덕트 형태 라디오 변경
    document.querySelectorAll('#form-duct-area input[name="shape"]').forEach(function (radio) {
      radio.addEventListener("change", function () {
        syncDuctAreaShapeUI(this.value);
      });
    });

    // 4개 폼 제출 바인딩
    document.getElementById("form-duct-airflow").addEventListener("submit", function (e) {
      e.preventDefault();
      runDuctAirflow();
    });
    document.getElementById("form-duct-area").addEventListener("submit", function (e) {
      e.preventDefault();
      runDuctArea();
    });
    document.getElementById("form-ventilation").addEventListener("submit", function (e) {
      e.preventDefault();
      runVentilation();
    });
    document.getElementById("form-pump-head").addEventListener("submit", function (e) {
      e.preventDefault();
      runPumpHead();
    });

    // 전체 삭제 버튼 (대시보드 & 이력 페이지)
    function handleClearAll() {
      if (Store.getHistory().length === 0) {
        showToast("삭제할 계산 이력이 없습니다.");
        return;
      }
      if (global.confirm("저장된 모든 계산 이력을 삭제하시겠습니까?")) {
        Store.clearHistory();
        refreshHistoryUI();
        showToast("모든 계산 이력을 삭제했습니다.");
      }
    }
    var dashClear = document.getElementById("dashClearHistoryBtn");
    var fullClear = document.getElementById("clearAllHistoryBtn");
    if (dashClear) dashClear.addEventListener("click", handleClearAll);
    if (fullClear) fullClear.addEventListener("click", handleClearAll);

    // 자동 저장 토글
    var autoSaveEl = document.getElementById("autoSaveToggle");
    if (autoSaveEl) {
      autoSaveEl.checked = Store.getAutoSave();
      autoSaveEl.addEventListener("change", function () {
        Store.setAutoSave(this.checked);
        showToast(this.checked ? "계산 시 자동 저장이 켜졌습니다." : "수동 저장 모드로 전환되었습니다.");
      });
    }

    // 초기 해시 라우팅 및 이력 로드
    var initialHash = (global.location.hash || "").replace("#", "");
    if (initialHash) navigateTo(initialHash);
    refreshHistoryUI();
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
