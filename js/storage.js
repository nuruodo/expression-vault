(function () {
  "use strict";

  var STORAGE_KEY = "expression-vault.library";
  var SCHEMA_VERSION = 1;

  var state = {
    version: SCHEMA_VERSION,
    categories: [],
    expressions: [],
  };

  function emptyState() {
    return {
      version: SCHEMA_VERSION,
      categories: [],
      expressions: [],
    };
  }

  function isStorageAvailable() {
    try {
      if (typeof localStorage === "undefined") {
        return false;
      }
      var probeKey = STORAGE_KEY + ".probe";
      localStorage.setItem(probeKey, "1");
      localStorage.removeItem(probeKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  function buildCategoryIdMap(categories) {
    var categoryIds = {};
    for (var i = 0; i < categories.length; i++) {
      categoryIds[categories[i].id] = true;
    }
    return categoryIds;
  }

  function filterExpressionsForCategories(expressions, categoryIds) {
    return expressions.filter(function (expression) {
      return Boolean(categoryIds[expression.categoryId]);
    });
  }

  function normalizeLoadedState(parsed) {
    var categories = Array.isArray(parsed.categories)
      ? parsed.categories.filter(isValidCategory).map(normalizeCategory)
      : [];
    var categoryIds = buildCategoryIdMap(categories);
    var expressions = Array.isArray(parsed.expressions)
      ? parsed.expressions
          .map(sanitizeExpression)
          .filter(function (expression) {
            return expression !== null;
          })
      : [];

    return {
      version:
        typeof parsed.version === "number" ? parsed.version : SCHEMA_VERSION,
      categories: categories,
      expressions: filterExpressionsForCategories(expressions, categoryIds),
    };
  }

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return (
      "id-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 11)
    );
  }

  function isNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) {
      return [];
    }
    return tags
      .filter(function (tag) {
        return typeof tag === "string";
      })
      .map(function (tag) {
        return tag.trim();
      })
      .filter(function (tag) {
        return tag.length > 0;
      });
  }

  function isValidCategory(item) {
    return (
      item &&
      typeof item === "object" &&
      isNonEmptyString(item.id) &&
      isNonEmptyString(item.name)
    );
  }

  function isValidExpression(item) {
    return (
      item &&
      typeof item === "object" &&
      isNonEmptyString(item.id) &&
      isNonEmptyString(item.categoryId) &&
      isNonEmptyString(item.name)
    );
  }

  function sanitizeExpression(item) {
    if (!isValidExpression(item)) {
      return null;
    }

    return normalizeExpression({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      notes: item.notes,
      tags: item.tags,
      code: item.code,
      favorite: item.favorite,
    });
  }

  function normalizeCategory(item) {
    return {
      id: String(item.id).trim(),
      name: String(item.name).trim(),
    };
  }

  function normalizeExpression(item) {
    return {
      id: String(item.id).trim(),
      categoryId: String(item.categoryId).trim(),
      name: String(item.name).trim(),
      notes: typeof item.notes === "string" ? item.notes : "",
      tags: normalizeTags(item.tags),
      code: item.code == null ? "" : String(item.code),
      favorite: Boolean(item.favorite),
    };
  }

  function normalizeLibrary(parsed) {
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Invalid backup file format.");
    }
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.expressions)) {
      throw new Error("Backup file is missing categories or expressions.");
    }

    var categories = parsed.categories
      .filter(isValidCategory)
      .map(normalizeCategory);

    var categoryIds = {};
    for (var i = 0; i < categories.length; i++) {
      categoryIds[categories[i].id] = true;
    }

    var expressions = [];
    for (var j = 0; j < parsed.expressions.length; j++) {
      var expression = sanitizeExpression(parsed.expressions[j]);
      if (expression && categoryIds[expression.categoryId]) {
        expressions.push(expression);
      }
    }

    return {
      version:
        typeof parsed.version === "number" ? parsed.version : SCHEMA_VERSION,
      categories: categories,
      expressions: expressions,
    };
  }

  function mergeRecordLists(existing, incoming, isValid, normalize) {
    var byId = {};
    var i;
    var merged = [];

    for (i = 0; i < existing.length; i++) {
      byId[existing[i].id] = existing[i];
    }

    for (i = 0; i < incoming.length; i++) {
      if (isValid(incoming[i])) {
        byId[incoming[i].id] = normalize(incoming[i]);
      }
    }

    for (var id in byId) {
      if (Object.prototype.hasOwnProperty.call(byId, id)) {
        merged.push(byId[id]);
      }
    }

    return merged;
  }

  function mergeLibraries(incoming) {
    var categories = mergeRecordLists(
      state.categories,
      incoming.categories,
      isValidCategory,
      normalizeCategory
    );

    var categoryIds = {};
    for (var i = 0; i < categories.length; i++) {
      categoryIds[categories[i].id] = true;
    }

    var expressionById = {};
    var k;

    for (k = 0; k < state.expressions.length; k++) {
      expressionById[state.expressions[k].id] = state.expressions[k];
    }

    for (k = 0; k < incoming.expressions.length; k++) {
      var incomingExpression = sanitizeExpression(incoming.expressions[k]);
      if (incomingExpression) {
        expressionById[incomingExpression.id] = incomingExpression;
      }
    }

    var expressions = [];
    for (var expressionId in expressionById) {
      if (Object.prototype.hasOwnProperty.call(expressionById, expressionId)) {
        var mergedExpression = expressionById[expressionId];
        if (categoryIds[mergedExpression.categoryId]) {
          expressions.push(mergedExpression);
        }
      }
    }

    return {
      version: incoming.version,
      categories: categories,
      expressions: expressions,
    };
  }

  function applyLibrary(nextState) {
    state = {
      version: nextState.version,
      categories: nextState.categories.slice(),
      expressions: nextState.expressions.slice(),
    };
    save();
  }

  function exportLibrary() {
    return JSON.stringify(
      {
        version: state.version,
        categories: state.categories,
        expressions: state.expressions,
      },
      null,
      2
    );
  }

  function importLibrary(jsonString, mode) {
    if (typeof jsonString !== "string" || !jsonString.trim()) {
      throw new Error("Backup file is empty.");
    }

    var parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (error) {
      throw new Error("Backup file is not valid JSON.");
    }

    var incoming = normalizeLibrary(parsed);

    if (incoming.categories.length === 0 && incoming.expressions.length === 0) {
      throw new Error("Backup file contains no valid library data.");
    }

    if (mode === "replace") {
      applyLibrary(incoming);
    } else if (mode === "merge") {
      applyLibrary(mergeLibraries(incoming));
    } else {
      throw new Error("Invalid import mode.");
    }

    return {
      categories: state.categories.length,
      expressions: state.expressions.length,
    };
  }

  function removeLegacyLicenseStorage() {
    if (!isStorageAvailable()) {
      return;
    }

    try {
      localStorage.removeItem("expression-vault.licenseKey");
    } catch (error) {
      /* Ignore — legacy cleanup only. */
    }
  }

  function load() {
    state = emptyState();

    if (!isStorageAvailable()) {
      return;
    }

    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        save();
        return;
      }

      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid library payload");
      }

      state = normalizeLoadedState(parsed);
    } catch (error) {
      state = emptyState();
      save();
    }
  }

  function save() {
    if (!isStorageAvailable()) {
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      /* Keep in-memory state; persistence unavailable in this session. */
    }
  }

  function findCategoryIndex(id) {
    return state.categories.findIndex(function (category) {
      return category.id === id;
    });
  }

  function findExpressionIndex(id) {
    return state.expressions.findIndex(function (expression) {
      return expression.id === id;
    });
  }

  function getCategory(id) {
    var index = findCategoryIndex(id);
    if (index === -1) {
      return null;
    }
    return Object.assign({}, state.categories[index]);
  }

  function getCategories() {
    return state.categories.map(function (category) {
      return Object.assign({}, category);
    });
  }

  function getExpression(id) {
    var index = findExpressionIndex(id);
    if (index === -1) {
      return null;
    }
    return Object.assign({}, state.expressions[index]);
  }

  function getExpressions(categoryId) {
    var list = state.expressions;
    if (typeof categoryId === "string" && categoryId.length > 0) {
      list = list.filter(function (expression) {
        return expression.categoryId === categoryId;
      });
    }
    return list.map(function (expression) {
      return Object.assign({}, expression);
    });
  }

  function createCategory(name) {
    if (!isNonEmptyString(name)) {
      throw new Error("Category name is required");
    }

    var category = {
      id: generateId(),
      name: name.trim(),
    };

    state.categories.push(category);
    save();
    return Object.assign({}, category);
  }

  function deleteCategory(id) {
    if (!isNonEmptyString(id)) {
      return false;
    }

    var index = findCategoryIndex(id);
    if (index === -1) {
      return false;
    }

    state.categories.splice(index, 1);
    state.expressions = state.expressions.filter(function (expression) {
      return expression.categoryId !== id;
    });
    save();
    return true;
  }

  function createExpression(data) {
    if (!data || typeof data !== "object") {
      throw new Error("Expression data is required");
    }
    if (!isNonEmptyString(data.categoryId)) {
      throw new Error("Expression categoryId is required");
    }
    if (!isNonEmptyString(data.name)) {
      throw new Error("Expression name is required");
    }
    if (findCategoryIndex(data.categoryId) === -1) {
      throw new Error("Category not found: " + data.categoryId);
    }

    var expression = normalizeExpression({
      id: generateId(),
      categoryId: data.categoryId,
      name: data.name,
      notes: data.notes,
      tags: data.tags,
      code: data.code,
      favorite: data.favorite,
    });

    state.expressions.push(expression);
    save();
    return Object.assign({}, expression);
  }

  function updateExpression(id, data) {
    if (!isNonEmptyString(id)) {
      return null;
    }
    if (!data || typeof data !== "object") {
      throw new Error("Expression update data is required");
    }

    var index = findExpressionIndex(id);
    if (index === -1) {
      return null;
    }

    var current = state.expressions[index];
    var nextCategoryId =
      data.categoryId !== undefined ? data.categoryId : current.categoryId;

    if (!isNonEmptyString(nextCategoryId)) {
      throw new Error("Expression categoryId is required");
    }
    if (findCategoryIndex(nextCategoryId) === -1) {
      throw new Error("Category not found: " + nextCategoryId);
    }
    if (data.name !== undefined && !isNonEmptyString(data.name)) {
      throw new Error("Expression name cannot be empty");
    }

    var updated = normalizeExpression({
      id: current.id,
      categoryId: nextCategoryId,
      name: data.name !== undefined ? data.name : current.name,
      notes: data.notes !== undefined ? data.notes : current.notes,
      tags: data.tags !== undefined ? data.tags : current.tags,
      code: data.code !== undefined ? data.code : current.code,
      favorite: data.favorite !== undefined ? data.favorite : current.favorite,
    });

    state.expressions[index] = updated;
    save();
    return Object.assign({}, updated);
  }

  function deleteExpression(id) {
    if (!isNonEmptyString(id)) {
      return false;
    }

    var index = findExpressionIndex(id);
    if (index === -1) {
      return false;
    }

    state.expressions.splice(index, 1);
    save();
    return true;
  }

  function toggleFavorite(id) {
    if (!isNonEmptyString(id)) {
      return null;
    }

    var index = findExpressionIndex(id);
    if (index === -1) {
      return null;
    }

    state.expressions[index].favorite = !state.expressions[index].favorite;
    save();
    return Object.assign({}, state.expressions[index]);
  }

  load();
  removeLegacyLicenseStorage();

  window.ExpressionVault = {
    createCategory: createCategory,
    deleteCategory: deleteCategory,
    createExpression: createExpression,
    updateExpression: updateExpression,
    deleteExpression: deleteExpression,
    toggleFavorite: toggleFavorite,
    getCategories: getCategories,
    getCategory: getCategory,
    getExpressions: getExpressions,
    getExpression: getExpression,
    exportLibrary: exportLibrary,
    importLibrary: importLibrary,
  };
})();
