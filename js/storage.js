/**
 * BUILDING TECH - LocalStorage 계산 이력 관리 모듈
 */
(function (global) {
  "use strict";

  var HISTORY_KEY = "building_tech_calc_history_v1";
  var AUTOSAVE_KEY = "building_tech_autosave_v1";
  var MAX_ITEMS = 50;

  // localStorage 접근 불가 환경 대비 메모리 폴백
  var memoryFallback = [];

  function readStorage(key, fallbackVal) {
    try {
      var raw = global.localStorage.getItem(key);
      if (raw === null) return fallbackVal;
      return JSON.parse(raw);
    } catch (e) {
      return fallbackVal;
    }
  }

  function writeStorage(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getHistory() {
    var list = readStorage(HISTORY_KEY, null);
    if (Array.isArray(list)) {
      memoryFallback = list;
      return list;
    }
    return memoryFallback.slice();
  }

  function saveHistoryItem(result) {
    var list = getHistory();
    var item = {
      id: "calc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      createdAt: new Date().toISOString(),
      type: result.type,
      title: result.title,
      memo: result.memo || "",
      inputs: result.inputs,
      primaryDisplay: result.primaryDisplay,
      summaryInputsText: result.summaryInputsText,
      summaryOutputText: result.summaryOutputText
    };

    list.unshift(item);
    if (list.length > MAX_ITEMS) {
      list = list.slice(0, MAX_ITEMS);
    }

    memoryFallback = list;
    writeStorage(HISTORY_KEY, list);
    return item;
  }

  function deleteHistoryItem(id) {
    var list = getHistory().filter(function (item) {
      return item.id !== id;
    });
    memoryFallback = list;
    writeStorage(HISTORY_KEY, list);
    return list;
  }

  function clearHistory() {
    memoryFallback = [];
    writeStorage(HISTORY_KEY, []);
    return [];
  }

  function getAutoSave() {
    var val = readStorage(AUTOSAVE_KEY, true);
    return val !== false;
  }

  function setAutoSave(enabled) {
    writeStorage(AUTOSAVE_KEY, Boolean(enabled));
  }

  function formatTimestamp(isoString) {
    try {
      var d = new Date(isoString);
      if (Number.isNaN(d.getTime())) return "";
      var yyyy = d.getFullYear();
      var mm = String(d.getMonth() + 1).padStart(2, "0");
      var dd = String(d.getDate()).padStart(2, "0");
      var hh = String(d.getHours()).padStart(2, "0");
      var min = String(d.getMinutes()).padStart(2, "0");
      return yyyy + "-" + mm + "-" + dd + " " + hh + ":" + min;
    } catch (e) {
      return "";
    }
  }

  global.BuildingTechStorage = {
    getHistory: getHistory,
    saveHistoryItem: saveHistoryItem,
    deleteHistoryItem: deleteHistoryItem,
    clearHistory: clearHistory,
    getAutoSave: getAutoSave,
    setAutoSave: setAutoSave,
    formatTimestamp: formatTimestamp
  };
})(window);
