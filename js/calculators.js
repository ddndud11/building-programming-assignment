/**
 * BUILDING TECH - 건축설비 스마트 계산기 핵심 공학 계산 및 검증 엔진
 * 순수 함수로 구성되어 브라우저 UI 및 검증 테스트에서 공통으로 사용됩니다.
 */
(function (global) {
  "use strict";

  var CALC_META = {
    "duct-airflow": {
      id: "duct-airflow",
      name: "덕트 풍량 계산기",
      shortName: "덕트 풍량",
      primaryUnit: "m³/h",
      sample: { velocity: "3", width: "500", height: "400", memo: "예제: 500×400mm 사각 덕트 (3m/s)" }
    },
    "duct-area": {
      id: "duct-area",
      name: "원형 및 사각 덕트 단면적 계산기",
      shortName: "덕트 단면적",
      primaryUnit: "m²",
      sample: { shape: "circular", diameter: "200", rectWidth: "500", rectHeight: "400", memo: "예제: 직경 200mm 원형 덕트" }
    },
    "ventilation": {
      id: "ventilation",
      name: "환기량 계산기",
      shortName: "환기량",
      primaryUnit: "m³/h",
      sample: { length: "10", width: "8", height: "3", ach: "2", memo: "예제: 10×8×3m 실내 (2회/h)" }
    },
    "pump-head": {
      id: "pump-head",
      name: "펌프 양정 계산기",
      shortName: "펌프 양정",
      primaryUnit: "m",
      sample: { staticHead: "10", frictionLoss: "3", localLoss: "2", pressureHead: "5", memo: "예제: 순환 펌프 기초 양정" }
    }
  };

  /**
   * 0으로 나누기 방지 유틸리티
   */
  function safeDivide(numerator, denominator, fallback) {
    if (fallback === undefined) fallback = 0;
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
      return fallback;
    }
    var res = numerator / denominator;
    return Number.isFinite(res) ? res : fallback;
  }

  /**
   * 숫자 포맷팅 (소수점 자릿수 제어 및 -0 방지)
   */
  function formatNumber(value, maxDecimals) {
    if (maxDecimals === undefined) maxDecimals = 2;
    if (!Number.isFinite(value)) return "0";
    var factor = Math.pow(10, maxDecimals);
    var rounded = Math.round((value + Number.EPSILON) * factor) / factor;
    if (Object.is(rounded, -0) || rounded === 0) rounded = 0;
    return rounded.toLocaleString("ko-KR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals
    });
  }

  /**
   * 고정 소수점 포맷 (단면적 등 정밀도 강조 시 사용)
   */
  function formatFixed(value, decimals) {
    if (decimals === undefined) decimals = 4;
    if (!Number.isFinite(value)) return "0";
    var rounded = Number(value.toFixed(decimals));
    if (Object.is(rounded, -0)) rounded = 0;
    return rounded.toLocaleString("ko-KR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  /**
   * 입력값 엄격 검증
   * @param {string|number} rawValue
   * @param {string} label
   * @param {{ allowZero?: boolean }} options
   * @returns {{ ok: boolean, value?: number, error?: string }}
   */
  function validateNumberInput(rawValue, label, options) {
    var opts = options || {};
    var allowZero = Boolean(opts.allowZero);

    if (rawValue === null || rawValue === undefined) {
      return { ok: false, error: label + " 값을 입력해주세요." };
    }

    var str = String(rawValue).trim();
    if (str === "") {
      return { ok: false, error: label + " 값을 입력해주세요." };
    }

    // 순수 숫자 형식만 허용 (지수 표기 오남용/문자 혼합 차단)
    if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(str)) {
      return { ok: false, error: label + "에는 유효한 숫자만 입력할 수 있습니다." };
    }

    var num = Number(str);
    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return { ok: false, error: label + " 값이 유효한 범위의 숫자가 아닙니다." };
    }

    if (num < 0) {
      return { ok: false, error: label + "에는 음수를 입력할 수 없습니다." };
    }

    if (!allowZero && num === 0) {
      return { ok: false, error: label + "에는 0보다 큰 값을 입력해주세요." };
    }

    return { ok: true, value: num };
  }

  function ensureFiniteResult(values) {
    for (var i = 0; i < values.length; i++) {
      if (!Number.isFinite(values[i]) || Number.isNaN(values[i])) {
        return false;
      }
    }
    return true;
  }

  /**
   * 기능 1. 덕트 풍량 계산기
   * A = (W/1000) * (H/1000), Q = V * A * 3600
   */
  function calculateDuctAirflow(input) {
    var errors = {};
    var vCheck = validateNumberInput(input.velocity, "풍속", { allowZero: true });
    var wCheck = validateNumberInput(input.width, "덕트 가로 길이", { allowZero: false });
    var hCheck = validateNumberInput(input.height, "덕트 세로 길이", { allowZero: false });

    if (!vCheck.ok) errors.velocity = vCheck.error;
    if (!wCheck.ok) errors.width = wCheck.error;
    if (!hCheck.ok) errors.height = hCheck.error;

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: errors, message: "입력값을 확인해주세요." };
    }

    var velocity = vCheck.value;
    var widthMm = wCheck.value;
    var heightMm = hCheck.value;

    var widthM = safeDivide(widthMm, 1000, 0);
    var heightM = safeDivide(heightMm, 1000, 0);
    var areaM2 = widthM * heightM;
    var airflowM3h = velocity * areaM2 * 3600;
    var airflowM3s = safeDivide(airflowM3h, 3600, 0);
    var airflowCmm = safeDivide(airflowM3h, 60, 0);

    if (!ensureFiniteResult([widthM, heightM, areaM2, airflowM3h, airflowM3s, airflowCmm])) {
      return { ok: false, errors: {}, message: "계산 결과가 허용 범위를 초과했습니다. 입력값을 줄여주세요." };
    }

    var velocityBadge =
      velocity === 0
        ? { text: "정지 상태 (0 m/s)", tone: "neutral" }
        : velocity < 3
          ? { text: "저속 구간 (분기·말단 덕트)", tone: "info" }
          : velocity <= 8
            ? { text: "적정 공조 풍속 (3~8 m/s)", tone: "success" }
            : { text: "고속 구간 (소음·마찰 검토)", tone: "warning" };

    return {
      ok: true,
      type: "duct-airflow",
      title: CALC_META["duct-airflow"].name,
      memo: (input.memo || "").trim(),
      statusBadge: velocityBadge,
      progressBars: [
        {
          label: "설계 풍속 게이지 (권장 3~8 m/s · 기준 최대 15 m/s)",
          valueText: formatNumber(velocity, 2) + " m/s",
          percent: Math.min(100, safeDivide(velocity, 15, 0) * 100),
          pill: velocityBadge.text,
          color: velocity > 8 ? "#f59e0b" : velocity >= 3 ? "#10b981" : "#2563eb"
        }
      ],
      inputs: {
        velocity: velocity,
        widthMm: widthMm,
        heightMm: heightMm
      },
      outputs: {
        widthM: widthM,
        heightM: heightM,
        areaM2: areaM2,
        velocity: velocity,
        airflowM3h: airflowM3h,
        airflowM3s: airflowM3s,
        airflowCmm: airflowCmm
      },
      primaryDisplay: {
        label: "계산된 덕트 풍량 (Q)",
        value: formatNumber(airflowM3h, 2),
        unit: "m³/h",
        raw: airflowM3h
      },
      subMetrics: [
        { label: "덕트 단면적 (A)", value: formatFixed(areaM2, 4) + " m²" },
        { label: "풍속 (V)", value: formatNumber(velocity, 2) + " m/s" },
        { label: "분당 풍량 (CMM)", value: formatNumber(airflowCmm, 2) + " m³/min" }
      ],
      formulas: [
        "덕트 단면적(A) = (가로[mm] ÷ 1,000) × (세로[mm] ÷ 1,000)",
        "풍량(Q) = 풍속(V) × 단면적(A) × 3,600"
      ],
      steps: [
        {
          title: "1단계: 덕트 치수 단위 환산 (mm → m)",
          detail: "가로 = " + formatNumber(widthMm, 2) + " mm ÷ 1,000 = " + formatFixed(widthM, 4) + " m, 세로 = " + formatNumber(heightMm, 2) + " mm ÷ 1,000 = " + formatFixed(heightM, 4) + " m"
        },
        {
          title: "2단계: 덕트 단면적(A) 계산",
          detail: "A = " + formatFixed(widthM, 4) + " m × " + formatFixed(heightM, 4) + " m = " + formatFixed(areaM2, 4) + " m²"
        },
        {
          title: "3단계: 시간당 풍량(Q) 계산",
          detail: "Q = " + formatNumber(velocity, 2) + " m/s × " + formatFixed(areaM2, 4) + " m² × 3,600 s/h = " + formatNumber(airflowM3h, 2) + " m³/h"
        }
      ],
      summaryInputsText: "풍속 " + formatNumber(velocity, 2) + " m/s · " + formatNumber(widthMm, 0) + "×" + formatNumber(heightMm, 0) + " mm",
      summaryOutputText: formatNumber(airflowM3h, 2) + " m³/h"
    };
  }

  /**
   * 기능 2. 원형 및 사각 덕트 단면적 계산기
   * 원형: A = π * D² / 4, 사각형: A = W * H
   */
  function calculateDuctArea(input) {
    var shape = input.shape === "rectangular" ? "rectangular" : "circular";
    var errors = {};

    if (shape === "circular") {
      var dCheck = validateNumberInput(input.diameter, "덕트 직경", { allowZero: false });
      if (!dCheck.ok) errors.diameter = dCheck.error;
      if (Object.keys(errors).length > 0) {
        return { ok: false, errors: errors, message: "입력값을 확인해주세요." };
      }

      var diameterMm = dCheck.value;
      var diameterM = safeDivide(diameterMm, 1000, 0);
      var areaM2 = (Math.PI * Math.pow(diameterM, 2)) / 4;
      var areaCm2 = areaM2 * 10000;
      var perimeterM = Math.PI * diameterM;

      if (!ensureFiniteResult([diameterM, areaM2, areaCm2, perimeterM])) {
        return { ok: false, errors: {}, message: "계산 결과가 허용 범위를 초과했습니다." };
      }

      return {
        ok: true,
        type: "duct-area",
        title: CALC_META["duct-area"].name,
        memo: (input.memo || "").trim(),
        statusBadge: { text: "원형 덕트 Ø" + formatNumber(diameterMm, 0) + "mm", tone: "info" },
        progressBars: [
          {
            label: "단면적 규모 지표 (기준 1.0000 m² 대비)",
            valueText: formatFixed(areaM2, 4) + " m² (" + formatNumber(Math.min(100, areaM2 * 100), 1) + "%)",
            percent: Math.min(100, areaM2 * 100),
            pill: "원형 단면",
            color: "#2563eb"
          }
        ],
        inputs: {
          shape: "circular",
          diameterMm: diameterMm
        },
        outputs: {
          shapeLabel: "원형 덕트",
          diameterM: diameterM,
          areaM2: areaM2,
          areaCm2: areaCm2,
          perimeterM: perimeterM
        },
        primaryDisplay: {
          label: "원형 덕트 단면적 (A)",
          value: formatFixed(areaM2, 4),
          unit: "m²",
          raw: areaM2
        },
        subMetrics: [
          { label: "덕트 형태", value: "원형 (Circular)" },
          { label: "cm² 환산", value: formatNumber(areaCm2, 2) + " cm²" },
          { label: "원주(둘레)", value: formatFixed(perimeterM, 3) + " m" }
        ],
        formulas: [
          "직경(D[m]) = 직경[mm] ÷ 1,000",
          "원형 단면적(A) = π × D² ÷ 4"
        ],
        steps: [
          {
            title: "1단계: 직경 단위 환산 (mm → m)",
            detail: "D = " + formatNumber(diameterMm, 2) + " mm ÷ 1,000 = " + formatFixed(diameterM, 4) + " m"
          },
          {
            title: "2단계: 원의 면적 공식 적용",
            detail: "A = π × (" + formatFixed(diameterM, 4) + " m)² ÷ 4 = 3.141593 × " + formatFixed(diameterM * diameterM, 6) + " ÷ 4 = " + formatFixed(areaM2, 4) + " m² (정밀값: " + areaM2.toFixed(6) + " m²)"
          }
        ],
        summaryInputsText: "원형 Ø" + formatNumber(diameterMm, 0) + " mm",
        summaryOutputText: formatFixed(areaM2, 4) + " m²"
      };
    }

    // 사각형 덕트
    var wCheck = validateNumberInput(input.rectWidth, "덕트 가로 길이", { allowZero: false });
    var hCheck = validateNumberInput(input.rectHeight, "덕트 세로 길이", { allowZero: false });
    if (!wCheck.ok) errors.rectWidth = wCheck.error;
    if (!hCheck.ok) errors.rectHeight = hCheck.error;

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: errors, message: "입력값을 확인해주세요." };
    }

    var rectWMm = wCheck.value;
    var rectHMm = hCheck.value;
    var rectWM = safeDivide(rectWMm, 1000, 0);
    var rectHM = safeDivide(rectHMm, 1000, 0);
    var rectAreaM2 = rectWM * rectHM;
    var rectAreaCm2 = rectAreaM2 * 10000;
    var rectPerimeterM = 2 * (rectWM + rectHM);

    if (!ensureFiniteResult([rectWM, rectHM, rectAreaM2, rectAreaCm2, rectPerimeterM])) {
      return { ok: false, errors: {}, message: "계산 결과가 허용 범위를 초과했습니다." };
    }

    return {
      ok: true,
      type: "duct-area",
      title: CALC_META["duct-area"].name,
      memo: (input.memo || "").trim(),
      statusBadge: { text: "사각형 덕트 " + formatNumber(rectWMm, 0) + "×" + formatNumber(rectHMm, 0) + "mm", tone: "info" },
      progressBars: [
        {
          label: "단면적 규모 지표 (기준 1.0000 m² 대비)",
          valueText: formatFixed(rectAreaM2, 4) + " m² (" + formatNumber(Math.min(100, rectAreaM2 * 100), 1) + "%)",
          percent: Math.min(100, rectAreaM2 * 100),
          pill: "사각형 단면",
          color: "#0f294a"
        }
      ],
      inputs: {
        shape: "rectangular",
        rectWidthMm: rectWMm,
        rectHeightMm: rectHMm
      },
      outputs: {
        shapeLabel: "사각형 덕트",
        widthM: rectWM,
        heightM: rectHM,
        areaM2: rectAreaM2,
        areaCm2: rectAreaCm2,
        perimeterM: rectPerimeterM
      },
      primaryDisplay: {
        label: "사각형 덕트 단면적 (A)",
        value: formatFixed(rectAreaM2, 4),
        unit: "m²",
        raw: rectAreaM2
      },
      subMetrics: [
        { label: "덕트 형태", value: "사각형 (Rectangular)" },
        { label: "cm² 환산", value: formatNumber(rectAreaCm2, 2) + " cm²" },
        { label: "둘레 길이", value: formatFixed(rectPerimeterM, 3) + " m" }
      ],
      formulas: [
        "W[m] = 가로[mm] ÷ 1,000, H[m] = 세로[mm] ÷ 1,000",
        "사각형 단면적(A) = W × H"
      ],
      steps: [
        {
          title: "1단계: 가로·세로 단위 환산 (mm → m)",
          detail: "W = " + formatNumber(rectWMm, 2) + " mm ÷ 1,000 = " + formatFixed(rectWM, 4) + " m, H = " + formatNumber(rectHMm, 2) + " mm ÷ 1,000 = " + formatFixed(rectHM, 4) + " m"
        },
        {
          title: "2단계: 사각형 면적 공식 적용",
          detail: "A = " + formatFixed(rectWM, 4) + " m × " + formatFixed(rectHM, 4) + " m = " + formatFixed(rectAreaM2, 4) + " m²"
        }
      ],
      summaryInputsText: "사각형 " + formatNumber(rectWMm, 0) + "×" + formatNumber(rectHMm, 0) + " mm",
      summaryOutputText: formatFixed(rectAreaM2, 4) + " m²"
    };
  }

  /**
   * 기능 3. 환기량 계산기
   * V = 가로 * 세로 * 높이, Q = V * 시간당 환기 횟수
   */
  function calculateVentilation(input) {
    var errors = {};
    var lCheck = validateNumberInput(input.length, "실내 가로 길이", { allowZero: false });
    var wCheck = validateNumberInput(input.width, "실내 세로 길이", { allowZero: false });
    var hCheck = validateNumberInput(input.height, "실내 높이", { allowZero: false });
    var nCheck = validateNumberInput(input.ach, "시간당 환기 횟수", { allowZero: true });

    if (!lCheck.ok) errors.length = lCheck.error;
    if (!wCheck.ok) errors.width = wCheck.error;
    if (!hCheck.ok) errors.height = hCheck.error;
    if (!nCheck.ok) errors.ach = nCheck.error;

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: errors, message: "입력값을 확인해주세요." };
    }

    var length = lCheck.value;
    var width = wCheck.value;
    var height = hCheck.value;
    var ach = nCheck.value;

    var floorArea = length * width;
    var roomVolume = floorArea * height;
    var requiredVentilation = roomVolume * ach;
    var ventilationCmm = safeDivide(requiredVentilation, 60, 0);

    if (!ensureFiniteResult([floorArea, roomVolume, requiredVentilation, ventilationCmm])) {
      return { ok: false, errors: {}, message: "계산 결과가 허용 범위를 초과했습니다." };
    }

    var achBadge =
      ach === 0
        ? { text: "환기 정지 (0 회/h)", tone: "neutral" }
        : ach <= 5
          ? { text: "일반 거실·사무실 수준 (1~5회/h)", tone: "success" }
          : ach <= 10
            ? { text: "회의실·다중이용 수준 (6~10회/h)", tone: "info" }
            : { text: "고환기 구역 (주방·화장실 등)", tone: "warning" };

    return {
      ok: true,
      type: "ventilation",
      title: CALC_META["ventilation"].name,
      memo: (input.memo || "").trim(),
      statusBadge: achBadge,
      progressBars: [
        {
          label: "시간당 환기 횟수 수준 (기준 최대 15회/h)",
          valueText: formatNumber(ach, 2) + " 회/h",
          percent: Math.min(100, safeDivide(ach, 15, 0) * 100),
          pill: achBadge.text,
          color: ach > 10 ? "#f59e0b" : ach > 5 ? "#2563eb" : "#10b981"
        }
      ],
      inputs: {
        length: length,
        width: width,
        height: height,
        ach: ach
      },
      outputs: {
        floorArea: floorArea,
        roomVolume: roomVolume,
        ach: ach,
        requiredVentilation: requiredVentilation,
        ventilationCmm: ventilationCmm
      },
      primaryDisplay: {
        label: "필요 환기량 (Q)",
        value: formatNumber(requiredVentilation, 2),
        unit: "m³/h",
        raw: requiredVentilation
      },
      subMetrics: [
        { label: "실내 체적 (V)", value: formatNumber(roomVolume, 2) + " m³" },
        { label: "시간당 환기 횟수", value: formatNumber(ach, 2) + " 회/h" },
        { label: "분당 환기량", value: formatNumber(ventilationCmm, 2) + " m³/min" }
      ],
      formulas: [
        "실내 체적(V) = 가로 × 세로 × 높이",
        "필요 환기량(Q) = 실내 체적(V) × 시간당 환기 횟수(N)"
      ],
      steps: [
        {
          title: "1단계: 실내 체적(V) 계산",
          detail: "V = " + formatNumber(length, 2) + " m × " + formatNumber(width, 2) + " m × " + formatNumber(height, 2) + " m = " + formatNumber(roomVolume, 2) + " m³ (바닥면적: " + formatNumber(floorArea, 2) + " m²)"
        },
        {
          title: "2단계: 필요 환기량(Q) 계산",
          detail: "Q = " + formatNumber(roomVolume, 2) + " m³ × " + formatNumber(ach, 2) + " 회/h = " + formatNumber(requiredVentilation, 2) + " m³/h"
        }
      ],
      summaryInputsText: formatNumber(length, 1) + "×" + formatNumber(width, 1) + "×" + formatNumber(height, 1) + "m · " + formatNumber(ach, 1) + "회/h",
      summaryOutputText: formatNumber(requiredVentilation, 2) + " m³/h"
    };
  }

  /**
   * 기능 4. 펌프 양정 계산기
   * H = 정수두 + 마찰 손실 수두 + 국부 손실 수두 + 압력수두
   */
  function calculatePumpHead(input) {
    var errors = {};
    var sCheck = validateNumberInput(input.staticHead, "정수두", { allowZero: true });
    var fCheck = validateNumberInput(input.frictionLoss, "배관 마찰 손실 수두", { allowZero: true });
    var lCheck = validateNumberInput(input.localLoss, "국부 손실 수두", { allowZero: true });
    var pCheck = validateNumberInput(input.pressureHead, "압력수두", { allowZero: true });

    if (!sCheck.ok) errors.staticHead = sCheck.error;
    if (!fCheck.ok) errors.frictionLoss = fCheck.error;
    if (!lCheck.ok) errors.localLoss = lCheck.error;
    if (!pCheck.ok) errors.pressureHead = pCheck.error;

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors: errors, message: "입력값을 확인해주세요." };
    }

    var staticHead = sCheck.value;
    var frictionLoss = fCheck.value;
    var localLoss = lCheck.value;
    var pressureHead = pCheck.value;

    var totalHead = staticHead + frictionLoss + localLoss + pressureHead;
    // 정수두 0 나누기 방지된 비율 계산
    var breakdown = [
      { label: "정수두", value: staticHead, ratio: safeDivide(staticHead, totalHead, 0) * 100, color: "#0f294a" },
      { label: "마찰 손실 수두", value: frictionLoss, ratio: safeDivide(frictionLoss, totalHead, 0) * 100, color: "#2563eb" },
      { label: "국부 손실 수두", value: localLoss, ratio: safeDivide(localLoss, totalHead, 0) * 100, color: "#60a5fa" },
      { label: "압력수두", value: pressureHead, ratio: safeDivide(pressureHead, totalHead, 0) * 100, color: "#64748b" }
    ];

    if (!ensureFiniteResult([totalHead])) {
      return { ok: false, errors: {}, message: "계산 결과가 허용 범위를 초과했습니다." };
    }

    var pumpBadge =
      totalHead < 15
        ? { text: "저양정 범위 (< 15m)", tone: "success" }
        : totalHead <= 40
          ? { text: "중양정 범위 (15~40m)", tone: "info" }
          : { text: "고양정 범위 (> 40m)", tone: "warning" };

    return {
      ok: true,
      type: "pump-head",
      title: CALC_META["pump-head"].name,
      memo: (input.memo || "").trim(),
      statusBadge: pumpBadge,
      inputs: {
        staticHead: staticHead,
        frictionLoss: frictionLoss,
        localLoss: localLoss,
        pressureHead: pressureHead
      },
      outputs: {
        staticHead: staticHead,
        frictionLoss: frictionLoss,
        localLoss: localLoss,
        pressureHead: pressureHead,
        totalHead: totalHead,
        breakdown: breakdown
      },
      primaryDisplay: {
        label: "총 필요 양정 (H)",
        value: formatNumber(totalHead, 2),
        unit: "m",
        raw: totalHead
      },
      subMetrics: [
        { label: "정수두", value: formatNumber(staticHead, 2) + " m" },
        { label: "총 손실 수두(마찰+국부)", value: formatNumber(frictionLoss + localLoss, 2) + " m" },
        { label: "압력수두", value: formatNumber(pressureHead, 2) + " m" }
      ],
      formulas: [
        "총 양정(H) = 정수두 + 마찰 손실 수두 + 국부 손실 수두 + 압력수두"
      ],
      steps: [
        {
          title: "1단계: 각 수두 항목 확인",
          detail: "정수두 = " + formatNumber(staticHead, 2) + " m, 마찰 손실 = " + formatNumber(frictionLoss, 2) + " m, 국부 손실 = " + formatNumber(localLoss, 2) + " m, 압력수두 = " + formatNumber(pressureHead, 2) + " m"
        },
        {
          title: "2단계: 총 필요 양정 합산",
          detail: "H = " + formatNumber(staticHead, 2) + " + " + formatNumber(frictionLoss, 2) + " + " + formatNumber(localLoss, 2) + " + " + formatNumber(pressureHead, 2) + " = " + formatNumber(totalHead, 2) + " m"
        }
      ],
      disclaimer: "※ 이 계산기는 사용자가 각 손실 수두를 직접 입력하는 기초 계산 도구입니다. 실제 펌프 선정에는 유량, 배관 조건, 효율 및 시스템 운전 조건에 대한 추가 검토가 필요합니다.",
      summaryInputsText: "정" + formatNumber(staticHead, 1) + " + 마" + formatNumber(frictionLoss, 1) + " + 국" + formatNumber(localLoss, 1) + " + 압" + formatNumber(pressureHead, 1) + " m",
      summaryOutputText: formatNumber(totalHead, 2) + " m"
    };
  }

  /**
   * 복사/공유용 텍스트 보고서 생성
   */
  function buildCopyText(result) {
    var lines = [
      "[BUILDING TECH - 건축설비 스마트 계산기]",
      "계산 항목: " + result.title
    ];
    if (result.memo) {
      lines.push("메모: " + result.memo);
    }
    lines.push("주요 결과: " + result.primaryDisplay.label + " = " + result.primaryDisplay.value + " " + result.primaryDisplay.unit);
    lines.push("입력 요약: " + result.summaryInputsText);
    lines.push("적용 공식:");
    result.formulas.forEach(function (f) {
      lines.push("  - " + f);
    });
    lines.push("계산 과정:");
    result.steps.forEach(function (s) {
      lines.push("  " + s.title + ": " + s.detail);
    });
    if (result.disclaimer) {
      lines.push(result.disclaimer);
    }
    return lines.join("\n");
  }

  global.BuildingTechCalc = {
    CALC_META: CALC_META,
    safeDivide: safeDivide,
    formatNumber: formatNumber,
    formatFixed: formatFixed,
    validateNumberInput: validateNumberInput,
    calculateDuctAirflow: calculateDuctAirflow,
    calculateDuctArea: calculateDuctArea,
    calculateVentilation: calculateVentilation,
    calculatePumpHead: calculatePumpHead,
    buildCopyText: buildCopyText
  };
})(window);
