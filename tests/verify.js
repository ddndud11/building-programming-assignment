(function (global) {
  "use strict";

  var Calc = global.BuildingTechCalc;
  var results = [];

  function addTest(name, expected, actual, passed) {
    results.push({ name: name, expected: expected, actual: actual, passed: Boolean(passed) });
  }

  // 1. 덕트 풍량 검증: 풍속 3m/s, 가로 500mm, 세로 400mm -> 2,160 m³/h
  var t1 = Calc.calculateDuctAirflow({ velocity: "3", width: "500", height: "400" });
  addTest(
    "기능 1: 덕트 풍량 (3m/s, 500×400mm)",
    "단면적 0.2000 m², 풍량 2,160 m³/h",
    t1.ok ? ("단면적 " + t1.outputs.areaM2.toFixed(4) + " m², 풍량 " + t1.primaryDisplay.value + " m³/h") : t1.message,
    t1.ok && Math.abs(t1.outputs.areaM2 - 0.2) < 1e-9 && Math.abs(t1.outputs.airflowM3h - 2160) < 1e-9
  );

  // 2. 원형 덕트 단면적 검증: 직경 200mm -> 약 0.0314 m²
  var t2 = Calc.calculateDuctArea({ shape: "circular", diameter: "200" });
  addTest(
    "기능 2: 원형 덕트 단면적 (직경 200mm)",
    "약 0.0314 m²",
    t2.ok ? (t2.primaryDisplay.value + " m²") : t2.message,
    t2.ok && Math.abs(t2.outputs.areaM2 - 0.0314159265) < 1e-6 && t2.primaryDisplay.value === "0.0314"
  );

  // 2-b. 사각형 덕트 단면적 검증: 500mm × 400mm -> 0.2000 m²
  var t2b = Calc.calculateDuctArea({ shape: "rectangular", rectWidth: "500", rectHeight: "400" });
  addTest(
    "기능 2-b: 사각 덕트 단면적 (500×400mm)",
    "0.2000 m²",
    t2b.ok ? (t2b.primaryDisplay.value + " m²") : t2b.message,
    t2b.ok && Math.abs(t2b.outputs.areaM2 - 0.2) < 1e-9 && t2b.primaryDisplay.value === "0.2000"
  );

  // 3. 환기량 검증: 10m × 8m × 3m, 2회/h -> 체적 240m³, 환기량 480 m³/h
  var t3 = Calc.calculateVentilation({ length: "10", width: "8", height: "3", ach: "2" });
  addTest(
    "기능 3: 환기량 (10×8×3m, 2회/h)",
    "체적 240 m³, 환기량 480 m³/h",
    t3.ok ? ("체적 " + t3.outputs.roomVolume + " m³, 환기량 " + t3.primaryDisplay.value + " m³/h") : t3.message,
    t3.ok && Math.abs(t3.outputs.roomVolume - 240) < 1e-9 && Math.abs(t3.outputs.requiredVentilation - 480) < 1e-9
  );

  // 4. 펌프 양정 검증: 10 + 3 + 2 + 5 -> 20 m
  var t4 = Calc.calculatePumpHead({ staticHead: "10", frictionLoss: "3", localLoss: "2", pressureHead: "5" });
  addTest(
    "기능 4: 펌프 양정 (10+3+2+5 m)",
    "총 양정 20 m",
    t4.ok ? ("총 양정 " + t4.primaryDisplay.value + " m") : t4.message,
    t4.ok && Math.abs(t4.outputs.totalHead - 20) < 1e-9
  );

  // 5. 빈 값 차단 검증
  var t5 = Calc.calculateDuctAirflow({ velocity: "", width: "500", height: "400" });
  addTest(
    "검증: 빈 입력값 차단",
    "계산 거부 및 오류 반환",
    t5.ok ? "계산 통과(오류)" : ("차단됨 (" + t5.errors.velocity + ")"),
    !t5.ok && Boolean(t5.errors.velocity)
  );

  // 6. 음수 입력 차단 검증
  var t6 = Calc.calculateVentilation({ length: "-10", width: "8", height: "3", ach: "2" });
  addTest(
    "검증: 음수 입력 차단",
    "계산 거부 및 음수 오류",
    t6.ok ? "계산 통과(오류)" : ("차단됨 (" + t6.errors.length + ")"),
    !t6.ok && Boolean(t6.errors.length)
  );

  // 7. 숫자가 아닌 값 차단 검증
  var t7 = Calc.calculatePumpHead({ staticHead: "abc", frictionLoss: "3", localLoss: "2", pressureHead: "5" });
  addTest(
    "검증: 비숫자 입력 차단",
    "계산 거부 및 숫자 오류",
    t7.ok ? "계산 통과(오류)" : ("차단됨 (" + t7.errors.staticHead + ")"),
    !t7.ok && Boolean(t7.errors.staticHead)
  );

  // 8. 치수 0 입력 차단 & 0으로 나누기 방지 검증
  var t8a = Calc.calculateDuctArea({ shape: "circular", diameter: "0" });
  var t8b = Calc.calculatePumpHead({ staticHead: "0", frictionLoss: "0", localLoss: "0", pressureHead: "0" });
  var safeDiv = Calc.safeDivide(100, 0, 0);
  var noNanInBreakdown = t8b.ok && t8b.outputs.breakdown.every(function (b) { return Number.isFinite(b.ratio); });
  addTest(
    "검증: 0 치수 차단 및 0 나누기 NaN 방지",
    "직경 0 거부 + 펌프 합계 0 NaN 없음 + safeDivide(100,0)=0",
    "직경0=" + (!t8a.ok) + ", 비율정상=" + noNanInBreakdown + ", safeDiv=" + safeDiv,
    !t8a.ok && noNanInBreakdown && safeDiv === 0
  );

  var passedCount = results.filter(function (r) { return r.passed; }).length;
  var summaryEl = document.getElementById("testSummary");
  var tbody = document.getElementById("testBody");

  summaryEl.className = "summary " + (passedCount === results.length ? "pass" : "fail");
  summaryEl.textContent = "총 " + results.length + "개 테스트 중 " + passedCount + "개 통과 (" + (passedCount === results.length ? "모두 정상" : "실패 항목 있음") + ")";

  tbody.innerHTML = results.map(function (r, idx) {
    return (
      "<tr>" +
      "<td>" + (idx + 1) + "</td>" +
      "<td><strong>" + r.name + "</strong></td>" +
      "<td>" + r.expected + "</td>" +
      "<td>" + r.actual + "</td>" +
      '<td><span class="badge ' + (r.passed ? "ok" : "err") + '">' + (r.passed ? "PASS" : "FAIL") + "</span></td>" +
      "</tr>"
    );
  }).join("");

  global.__BUILDING_TECH_TEST_RESULTS__ = {
    total: results.length,
    passed: passedCount,
    results: results
  };
})(window);
