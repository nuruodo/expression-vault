(function () {
  "use strict";

  var store = window.ExpressionVault;
  if (!store) {
    return;
  }

  var uiState = {
    globalFilter: "all",
    selectedCategoryId: null,
    searchQuery: "",
  };

  var searchRafId = null;
  var codeSaveTimers = {};
  var CODE_PLACEHOLDER = "// Paste or type your expression here...";

  var sidebarFiltersEl = document.getElementById("sidebar-filters");
  var categoryListEl = document.getElementById("category-list");
  var expressionListEl = document.getElementById("expression-list");
  var contentTitleEl = document.getElementById("content-title");
  var contentCountEl = document.getElementById("content-count");
  var searchInputEl = document.getElementById("search-input");
  var btnAddCategory = document.getElementById("btn-add-category");
  var btnGrabFromSelection = document.getElementById("btn-grab-from-selection");
  var btnAddExpression = document.getElementById("btn-add-expression");
  var btnSettings = document.getElementById("btn-settings");
  var settingsMenu = document.getElementById("settings-menu");
  var importFileInput = document.getElementById("import-file-input");
  var expressionModal = document.getElementById("expression-modal");
  var modalDialogEl = expressionModal
    ? expressionModal.querySelector(".modal__dialog")
    : null;
  var expressionForm = document.getElementById("expression-form");
  var modalTitleEl = document.getElementById("modal-title");
  var exprIdInput = document.getElementById("expr-id");
  var exprNameInput = document.getElementById("expr-name");
  var exprCategorySelect = document.getElementById("expr-category");
  var exprNotesInput = document.getElementById("expr-notes");
  var exprTagsInput = document.getElementById("expr-tags");
  var exprCodeSection = document.getElementById("expr-code-section");
  var exprCodeModalInput = document.getElementById("expr-code-modal");
  var hostBridge = window.HostBridge;

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseTagsInput(value) {
    if (!value || typeof value !== "string") {
      return [];
    }
    return value
      .split(",")
      .map(function (tag) {
        return tag.trim();
      })
      .filter(function (tag) {
        return tag.length > 0;
      });
  }

  function tagsToInput(tags) {
    return Array.isArray(tags) ? tags.join(", ") : "";
  }

  var STAR_ICON =
    '<svg class="expr-card__star" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">' +
    '<path d="M6 1.2l1.45 2.93 3.24.47-2.35 2.29.55 3.23L6 8.77 3.11 10.12l.55-3.23L1.31 4.6l3.24-.47L6 1.2z" fill="currentColor" />' +
    "</svg>";

  function matchesSearch(expression, query) {
    if ((expression.name || "").toLowerCase().indexOf(query) !== -1) {
      return true;
    }
    if ((expression.notes || "").toLowerCase().indexOf(query) !== -1) {
      return true;
    }
    var tags = Array.isArray(expression.tags) ? expression.tags : [];
    for (var i = 0; i < tags.length; i++) {
      if (String(tags[i]).toLowerCase().indexOf(query) !== -1) {
        return true;
      }
    }
    return false;
  }

  function getContentTitle() {
    if (uiState.selectedCategoryId) {
      var category = store.getCategory(uiState.selectedCategoryId);
      if (category) {
        return category.name;
      }
    }
    if (uiState.globalFilter === "favorites") {
      return "Favorites";
    }
    return "All Expressions";
  }

  function getEmptyContentTitle() {
    if (uiState.searchQuery.trim()) {
      return "No matching expressions";
    }
    if (uiState.globalFilter === "favorites") {
      return uiState.selectedCategoryId
        ? "No favorites in this category"
        : "No favorites yet";
    }
    if (uiState.selectedCategoryId) {
      return "No expressions in this category";
    }
    return "No expressions saved";
  }

  function renderEmptyState(type) {
    if (type === "sidebar") {
      return (
        '<div class="empty-state empty-state--sidebar">' +
        '<svg class="empty-state__icon" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">' +
        '<rect x="3" y="5" width="22" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.25" />' +
        '<line x1="3" y1="10" x2="25" y2="10" stroke="currentColor" stroke-width="1.25" />' +
        '<line x1="8" y1="14" x2="20" y2="14" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity="0.5" />' +
        '<line x1="8" y1="17.5" x2="16" y2="17.5" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity="0.5" />' +
        "</svg>" +
        '<p class="empty-state__title">No categories</p>' +
        '<p class="empty-state__hint">Use <strong>+ Category</strong> to organize your expressions.</p>' +
        "</div>"
      );
    }

    var title = getEmptyContentTitle();
    var hint = uiState.searchQuery.trim()
      ? "Try a different search term."
      : uiState.globalFilter === "favorites"
        ? "Star an expression to add it here."
        : 'Use <strong>+ Expression</strong> to save your first snippet.';

    return (
      '<div class="empty-state empty-state--content">' +
      '<svg class="empty-state__icon" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">' +
      '<rect x="4" y="3" width="24" height="26" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.25" />' +
      '<polyline points="8,10 12,14 8,18" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" />' +
      '<line x1="14" y1="18" x2="22" y2="18" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity="0.5" />' +
      '<line x1="14" y1="22" x2="20" y2="22" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity="0.5" />' +
      "</svg>" +
      '<p class="empty-state__title">' +
      escapeHtml(title) +
      "</p>" +
      '<p class="empty-state__hint">' +
      hint +
      "</p>" +
      "</div>"
    );
  }

  function getFilteredExpressions() {
    var expressions = store.getExpressions(
      uiState.selectedCategoryId || undefined
    );

    if (uiState.globalFilter === "favorites") {
      expressions = expressions.filter(function (expression) {
        return expression.favorite;
      });
    }

    var query = uiState.searchQuery.trim().toLowerCase();
    if (!query) {
      return expressions;
    }

    return expressions.filter(function (expression) {
      return matchesSearch(expression, query);
    });
  }

  function renderSidebarFilters() {
    var allActive =
      uiState.globalFilter === "all" && !uiState.selectedCategoryId;
    var favoritesActive =
      uiState.globalFilter === "favorites" && !uiState.selectedCategoryId;

    sidebarFiltersEl.innerHTML =
      '<span class="sidebar__filters-label">Filter</span>' +
      '<button type="button" class="category-item category-item--all sidebar-filter' +
      (allActive ? " is-active" : "") +
      '" data-action="select-global-filter" data-filter="all">' +
      '<span class="category-item__name">All Expressions</span>' +
      "</button>" +
      '<button type="button" class="category-item category-item--all sidebar-filter' +
      (favoritesActive ? " is-active" : "") +
      '" data-action="select-global-filter" data-filter="favorites">' +
      '<svg class="sidebar-filter__icon sidebar-filter__icon--star" width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">' +
      '<path d="M6 1.2l1.45 2.93 3.24.47-2.35 2.29.55 3.23L6 8.77 3.11 10.12l.55-3.23L1.31 4.6l3.24-.47L6 1.2z" fill="currentColor" />' +
      "</svg>" +
      '<span class="category-item__name">Favorites</span>' +
      "</button>";
  }

  function renderCategories() {
    var categories = store.getCategories();

    if (categories.length === 0) {
      categoryListEl.innerHTML =
        '<span class="sidebar__filters-label">Categories</span>' +
        renderEmptyState("sidebar");
      return;
    }

    var html =
      '<span class="sidebar__filters-label">Categories</span>';

    html += categories
      .map(function (category) {
        var isActive = uiState.selectedCategoryId === category.id;
        return (
          '<div class="category-item' +
          (isActive ? " is-active" : "") +
          '">' +
          '<button type="button" class="category-item__select" data-action="select-category" data-id="' +
          escapeHtml(category.id) +
          '">' +
          '<span class="category-item__name">' +
          escapeHtml(category.name) +
          "</span>" +
          "</button>" +
          '<button type="button" class="btn btn--icon btn--sm category-item__delete" data-action="delete-category" data-id="' +
          escapeHtml(category.id) +
          '" aria-label="Delete category ' +
          escapeHtml(category.name) +
          '">×</button>' +
          "</div>"
        );
      })
      .join("");

    categoryListEl.innerHTML = html;
  }

  function renderExpressionCard(expression) {
    var tagsHtml = (Array.isArray(expression.tags) ? expression.tags : [])
      .map(function (tag) {
        return '<span class="tag">' + escapeHtml(tag) + "</span>";
      })
      .join("");

    var notesHtml = expression.notes
      ? '<p class="expr-card__notes">' + escapeHtml(expression.notes) + "</p>"
      : "";

    var code = expression.code == null ? "" : String(expression.code);
    var codeHtml =
      '<div class="expr-card__code-wrap">' +
      '<div class="expr-card__code-bar">' +
      '<button type="button" class="btn btn--ghost btn--xs" data-action="copy-code" data-id="' +
      escapeHtml(expression.id) +
      '" aria-label="Copy expression code">Copy Code</button>' +
      "</div>" +
      '<textarea class="expr-card__code" data-expression-id="' +
      escapeHtml(expression.id) +
      '" spellcheck="false" autocomplete="off" aria-label="Expression code for ' +
      escapeHtml(expression.name) +
      '" placeholder="' +
      escapeHtml(CODE_PLACEHOLDER) +
      '">' +
      escapeHtml(code) +
      "</textarea>" +
      "</div>";

    return (
      '<article class="expr-card" data-id="' +
      escapeHtml(expression.id) +
      '">' +
      '<header class="expr-card__header">' +
      '<button type="button" class="expr-card__favorite' +
      (expression.favorite ? " is-favorite" : "") +
      '" data-action="toggle-favorite" data-id="' +
      escapeHtml(expression.id) +
      '" aria-label="' +
      (expression.favorite ? "Remove from favorites" : "Add to favorites") +
      '" aria-pressed="' +
      (expression.favorite ? "true" : "false") +
      '">' +
      STAR_ICON +
      "</button>" +
      '<h3 class="expr-card__name">' +
      escapeHtml(expression.name) +
      "</h3>" +
      '<div class="expr-card__actions">' +
      '<button type="button" class="btn btn--sm btn--accent" data-action="apply-expression" data-id="' +
      escapeHtml(expression.id) +
      '">Apply</button>' +
      '<button type="button" class="btn btn--sm" data-action="edit-expression" data-id="' +
      escapeHtml(expression.id) +
      '">Edit</button>' +
      '<button type="button" class="btn btn--sm btn--danger" data-action="delete-expression" data-id="' +
      escapeHtml(expression.id) +
      '">Delete</button>' +
      "</div>" +
      "</header>" +
      '<div class="expr-card__body">' +
      '<div class="expr-card__tags">' +
      tagsHtml +
      "</div>" +
      notesHtml +
      codeHtml +
      "</div>" +
      "</article>"
    );
  }

  function isInlineCodeEditing() {
    var active = document.activeElement;
    return Boolean(
      active &&
        active.classList &&
        active.classList.contains("expr-card__code")
    );
  }

  function renderExpressions() {
    if (!contentTitleEl || !contentCountEl || !expressionListEl) {
      return;
    }

    if (isInlineCodeEditing()) {
      return;
    }

    var expressions = getFilteredExpressions();

    contentTitleEl.textContent = getContentTitle();
    contentCountEl.textContent =
      expressions.length + (expressions.length === 1 ? " item" : " items");

    if (expressions.length === 0) {
      expressionListEl.innerHTML = renderEmptyState("content");
      return;
    }

    expressionListEl.innerHTML = expressions
      .map(renderExpressionCard)
      .join("");
  }

  function render() {
    if (!sidebarFiltersEl || !categoryListEl || !expressionListEl) {
      return;
    }

    if (
      uiState.selectedCategoryId &&
      !store.getCategory(uiState.selectedCategoryId)
    ) {
      uiState.selectedCategoryId = null;
    }

    renderSidebarFilters();
    renderCategories();
    renderExpressions();
  }

  function populateCategorySelect(selectedId) {
    var categories = store.getCategories();
    var previousValue = exprCategorySelect.value;

    exprCategorySelect.innerHTML = categories
      .map(function (category) {
        return (
          '<option value="' +
          escapeHtml(category.id) +
          '">' +
          escapeHtml(category.name) +
          "</option>"
        );
      })
      .join("");

    if (selectedId && categories.some(function (c) { return c.id === selectedId; })) {
      exprCategorySelect.value = selectedId;
    } else if (
      previousValue &&
      categories.some(function (c) { return c.id === previousValue; })
    ) {
      exprCategorySelect.value = previousValue;
    } else if (categories.length > 0) {
      exprCategorySelect.value = categories[0].id;
    }
  }

  function readExpressionForm() {
    var formData = new FormData(expressionForm);

    return {
      id: String(formData.get("id") || exprIdInput.value || "").trim(),
      categoryId: String(
        formData.get("categoryId") || exprCategorySelect.value || ""
      ).trim(),
      name: String(formData.get("name") || exprNameInput.value || "").trim(),
      notes: String(formData.get("notes") || exprNotesInput.value || ""),
      tags: parseTagsInput(
        String(formData.get("tags") || exprTagsInput.value || "")
      ),
      code: String(
        formData.get("code") != null
          ? formData.get("code")
          : exprCodeModalInput
            ? exprCodeModalInput.value
            : ""
      ),
    };
  }

  function setExpressionFormValues(values) {
    exprIdInput.value = values.id || "";
    exprNameInput.value = values.name || "";
    exprCategorySelect.value = values.categoryId || "";
    exprNotesInput.value = values.notes || "";
    exprTagsInput.value = values.tags || "";
    if (exprCodeModalInput) {
      exprCodeModalInput.value = values.code || "";
    }
  }

  function clearExpressionForm() {
    exprIdInput.value = "";
    exprNameInput.value = "";
    exprNotesInput.value = "";
    exprTagsInput.value = "";
    if (exprCodeModalInput) {
      exprCodeModalInput.value = "";
    }
  }

  function getExpressionCodeForApply(id) {
    var card = expressionListEl.querySelector(
      '.expr-card[data-id="' + id + '"]'
    );
    var textarea = card ? card.querySelector(".expr-card__code") : null;

    if (textarea) {
      flushInlineCodeSave(textarea);
      return textarea.value;
    }

    var expression = store.getExpression(id);
    return expression && expression.code != null ? String(expression.code) : "";
  }

  function copyTextToClipboard(text, callback) {
    if (!text) {
      callback(false);
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(function () {
          callback(true);
        })
        .catch(function () {
          copyTextToClipboardFallback(text, callback);
        });
      return;
    }

    copyTextToClipboardFallback(text, callback);
  }

  function copyTextToClipboardFallback(text, callback) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "readonly");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();

    var copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }

    document.body.removeChild(textarea);
    callback(copied);
  }

  function handleCopyCode(id, button) {
    if (!id) {
      return;
    }

    var code = getExpressionCodeForApply(id);
    if (!code.trim()) {
      showNotification("No code to copy.", "warning");
      return;
    }

    copyTextToClipboard(code, function (success) {
      if (!success) {
        showNotification("Could not copy to clipboard.", "error");
        return;
      }

      if (!button) {
        return;
      }

      var originalLabel = button.textContent;
      button.textContent = "Copied";
      button.classList.add("is-copied");
      button.disabled = true;

      window.setTimeout(function () {
        button.textContent = originalLabel;
        button.classList.remove("is-copied");
        button.disabled = false;
      }, 1200);
    });
  }

  function closeSettingsMenu() {
    if (!settingsMenu || !btnSettings) {
      return;
    }
    settingsMenu.hidden = true;
    btnSettings.setAttribute("aria-expanded", "false");
  }

  function toggleSettingsMenu() {
    if (!settingsMenu || !btnSettings) {
      return;
    }
    var isOpen = settingsMenu.hidden;
    settingsMenu.hidden = !isOpen;
    btnSettings.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  function isCepFsAvailable() {
    return Boolean(
      window.cep &&
        window.cep.fs &&
        typeof window.cep.fs.showSaveDialogEx === "function" &&
        typeof window.cep.fs.writeFile === "function"
    );
  }

  function isCepFsSuccess(result) {
    if (!result) {
      return false;
    }
    if (result.err === undefined || result.err === null) {
      return true;
    }
    if (window.cep && window.cep.fs && window.cep.fs.NO_ERROR !== undefined) {
      return result.err === window.cep.fs.NO_ERROR;
    }
    return result.err === 0;
  }

  function exportLibraryBackup() {
    closeSettingsMenu();

    if (!isCepFsAvailable()) {
      showNotification(
        "Native file export is unavailable. Open Expression Vault inside After Effects.",
        "warning"
      );
      return;
    }

    var saveResult = window.cep.fs.showSaveDialogEx(
      "Export Expression Vault Library",
      "",
      ["*.json"],
      "expression-vault-backup.json",
      "JSON (*.json)",
      "",
      ""
    );

    if (!saveResult || !saveResult.data) {
      return;
    }

    if (!isCepFsSuccess(saveResult)) {
      showNotification("Export canceled or no destination was selected.", "warning");
      return;
    }

    var libraryJson = store.exportLibrary();
    var encoding =
      window.cep.encoding && window.cep.encoding.UTF8
        ? window.cep.encoding.UTF8
        : "UTF8";
    var writeResult = window.cep.fs.writeFile(
      saveResult.data,
      libraryJson,
      encoding
    );

    if (!isCepFsSuccess(writeResult)) {
      showNotification(
        "Could not write the backup file to the selected location.",
        "error"
      );
      return;
    }

    showNotification("Library exported successfully!", "success");
  }

  function triggerImportLibrary() {
    closeSettingsMenu();
    if (importFileInput) {
      importFileInput.click();
    }
  }

  function handleImportFileChange(event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      try {
        var replace = window.confirm(
          "Replace your entire library?\n\nOK = Replace all current data\nCancel = Merge with current library"
        );
        var result = store.importLibrary(
          String(reader.result || ""),
          replace ? "replace" : "merge"
        );

        uiState.selectedCategoryId = null;
        uiState.globalFilter = "all";
        render();

        showNotification(
          "Import complete: " +
            result.categories +
            " categories, " +
            result.expressions +
            " expressions.",
          "success"
        );
      } catch (error) {
        showNotification(error.message || "Failed to import library.", "error");
      }
    };

    reader.onerror = function () {
      showNotification("Could not read the selected backup file.", "error");
    };

    reader.readAsText(file);
  }

  function showHostError(result, fallbackMessage) {
    showNotification(
      result && result.error ? result.error : fallbackMessage,
      "warning"
    );
  }

  function handleApplyExpression(id) {
    if (!id) {
      return;
    }

    if (!hostBridge || !hostBridge.isAvailable()) {
      showNotification(
        "Expression Vault must be run inside After Effects.",
        "warning"
      );
      return;
    }

    var code = getExpressionCodeForApply(id);
    if (!code.trim()) {
      showNotification("This expression has no code to apply.", "warning");
      return;
    }

    hostBridge.applyExpressionToSelection(code, function (result) {
      if (!result || !result.success) {
        showHostError(result, "Failed to apply expression.");
        return;
      }

      var message =
        "Applied to " +
        result.applied +
        " propert" +
        (result.applied === 1 ? "y" : "ies") +
        ".";
      if (result.skipped > 0) {
        message += " Skipped " + result.skipped + " unsupported selection item(s).";
      }
      showNotification(message, "success");
    });
  }

  function resolveGrabTargetCategoryId() {
    var categories = store.getCategories();
    if (categories.length === 0) {
      showNotification("Create a category before grabbing an expression.", "warning");
      return null;
    }

    if (
      uiState.selectedCategoryId &&
      store.getCategory(uiState.selectedCategoryId)
    ) {
      return uiState.selectedCategoryId;
    }

    showNotification(
      "Select a category in the sidebar before grabbing an expression.",
      "warning"
    );
    return null;
  }

  function handleGrabFromSelection() {
    if (!hostBridge || !hostBridge.isAvailable()) {
      showNotification(
        "Expression Vault must be run inside After Effects.",
        "warning"
      );
      return;
    }

    var categoryId = resolveGrabTargetCategoryId();
    if (!categoryId) {
      return;
    }

    hostBridge.grabExpressionFromSelection(function (result) {
      if (!result || !result.success) {
        showHostError(result, "Failed to grab expression from After Effects.");
        return;
      }

      try {
        store.createExpression({
          categoryId: categoryId,
          name: "Grabbed Expression",
          notes: "",
          tags: [],
          code: result.code || "",
          favorite: false,
        });
        render();
        showNotification("Expression grabbed from selection.", "success");
      } catch (error) {
        showNotification(
          error.message || "Failed to save grabbed expression.",
          "error"
        );
      }
    });
  }

  function handleGrabFromAE() {
    if (!hostBridge || !hostBridge.isAvailable()) {
      showNotification(
        "Expression Vault must be run inside After Effects.",
        "warning"
      );
      return;
    }

    hostBridge.getExpressionFromSelection(function (result) {
      if (!result || !result.success) {
        showHostError(result, "Failed to grab expression from After Effects.");
        return;
      }

      if (!exprCodeModalInput) {
        return;
      }

      exprCodeModalInput.value = result.code || "";
      exprCodeModalInput.focus();
      showNotification("Expression grabbed from After Effects.", "success");
    });
  }

  function saveInlineCode(textarea) {
    var id = textarea.getAttribute("data-expression-id");
    if (!id) {
      return;
    }

    var code = textarea.value;
    var current = store.getExpression(id);
    if (!current || current.code === code) {
      return;
    }

    store.updateExpression(id, { code: code });
  }

  function scheduleInlineCodeSave(textarea) {
    var id = textarea.getAttribute("data-expression-id");
    if (!id) {
      return;
    }

    if (codeSaveTimers[id]) {
      clearTimeout(codeSaveTimers[id]);
    }

    codeSaveTimers[id] = setTimeout(function () {
      delete codeSaveTimers[id];
      if (document.body.contains(textarea)) {
        saveInlineCode(textarea);
      }
    }, 400);
  }

  function flushInlineCodeSave(textarea) {
    var id = textarea.getAttribute("data-expression-id");
    if (id && codeSaveTimers[id]) {
      clearTimeout(codeSaveTimers[id]);
      delete codeSaveTimers[id];
    }
    saveInlineCode(textarea);
  }

  function handleInlineCodeInput(event) {
    if (!event.target.classList.contains("expr-card__code")) {
      return;
    }
    scheduleInlineCodeSave(event.target);
  }

  function handleInlineCodeBlur(event) {
    if (!event.target.classList.contains("expr-card__code")) {
      return;
    }
    flushInlineCodeSave(event.target);
  }

  function openExpressionModal(expressionId) {
    var categories = store.getCategories();
    if (categories.length === 0) {
      showNotification("Create a category before adding an expression.", "warning");
      return;
    }

    populateCategorySelect(
      expressionId ? null : uiState.selectedCategoryId
    );

    if (expressionId) {
      var expression = store.getExpression(expressionId);
      if (!expression) {
        return;
      }

      if (modalDialogEl) {
        modalDialogEl.classList.remove("modal__dialog--add");
        modalDialogEl.classList.add("modal__dialog--edit");
      }

      modalTitleEl.textContent = "Edit Expression";
      if (exprCodeSection) {
        exprCodeSection.hidden = true;
      }
      setExpressionFormValues({
        id: expression.id,
        name: expression.name,
        categoryId: expression.categoryId,
        notes: expression.notes,
        tags: tagsToInput(expression.tags),
      });
    } else {
      if (modalDialogEl) {
        modalDialogEl.classList.remove("modal__dialog--edit");
        modalDialogEl.classList.add("modal__dialog--add");
      }

      modalTitleEl.textContent = "Add Expression";
      if (exprCodeSection) {
        exprCodeSection.hidden = false;
      }
      clearExpressionForm();
      if (uiState.selectedCategoryId) {
        exprCategorySelect.value = uiState.selectedCategoryId;
      }
    }

    expressionModal.hidden = false;
    expressionModal.setAttribute("aria-hidden", "false");
    exprNameInput.focus();
  }

  function closeExpressionModal() {
    expressionModal.hidden = true;
    expressionModal.setAttribute("aria-hidden", "true");
    clearExpressionForm();
  }

  function handleAddCategory() {
    var name = window.prompt("Category name:");
    if (name === null) {
      return;
    }

    name = name.trim();
    if (!name) {
      showNotification("Category name cannot be empty.", "warning");
      return;
    }

    try {
      var category = store.createCategory(name);
      uiState.globalFilter = "all";
      uiState.selectedCategoryId = category.id;
      render();
    } catch (error) {
      showNotification(error.message || "Failed to create category.", "error");
    }
  }

  function handleDeleteCategory(id) {
    var category = store.getCategory(id);
    if (!category) {
      return;
    }

    var confirmed = window.confirm(
      'Delete category "' +
        category.name +
        '"? All expressions in this category will also be deleted.'
    );
    if (!confirmed) {
      return;
    }

    store.deleteCategory(id);
    if (uiState.selectedCategoryId === id) {
      uiState.selectedCategoryId = null;
    }
    render();
  }

  function handleDeleteExpression(id) {
    var expression = store.getExpression(id);
    if (!expression) {
      return;
    }

    var confirmed = window.confirm(
      'Delete expression "' + expression.name + '"?'
    );
    if (!confirmed) {
      return;
    }

    store.deleteExpression(id);
    render();
  }

  function handleToggleFavorite(id) {
    var expression = store.getExpression(id);
    if (!expression) {
      return;
    }

    store.toggleFavorite(id);

    if (uiState.globalFilter === "favorites") {
      renderExpressions();
      return;
    }

    var button = expressionListEl.querySelector(
      '[data-action="toggle-favorite"][data-id="' + id + '"]'
    );
    var updated = store.getExpression(id);

    if (!button || !updated) {
      renderExpressions();
      return;
    }

    button.classList.toggle("is-favorite", updated.favorite);
    button.setAttribute(
      "aria-label",
      updated.favorite ? "Remove from favorites" : "Add to favorites"
    );
    button.setAttribute("aria-pressed", updated.favorite ? "true" : "false");
  }

  function scheduleSearchRender() {
    if (!searchInputEl) {
      return;
    }

    if (searchRafId !== null) {
      cancelAnimationFrame(searchRafId);
    }

    searchRafId = requestAnimationFrame(function () {
      searchRafId = null;
      uiState.searchQuery = searchInputEl.value;
      renderExpressions();
    });
  }

  function handleExpressionFormSubmit(event) {
    event.preventDefault();

    var formValues = readExpressionForm();
    var payload = {
      categoryId: formValues.categoryId,
      name: formValues.name,
      notes: formValues.notes,
      tags: formValues.tags,
    };

    if (!payload.name) {
      showNotification("Expression name is required.", "warning");
      exprNameInput.focus();
      return;
    }

    if (!payload.categoryId) {
      showNotification("Please select a category.", "warning");
      exprCategorySelect.focus();
      return;
    }

    try {
      if (formValues.id) {
        store.updateExpression(formValues.id, payload);
      } else {
        store.createExpression(
          Object.assign({ code: formValues.code || "" }, payload)
        );
      }
      closeExpressionModal();
      render();
    } catch (error) {
      showNotification(error.message || "Failed to save expression.", "error");
    }
  }

  function handleDocumentClick(event) {
    var target = event.target.closest("[data-action]");

    if (
      settingsMenu &&
      btnSettings &&
      !settingsMenu.hidden &&
      !event.target.closest(".settings")
    ) {
      closeSettingsMenu();
    }

    if (!target) {
      return;
    }

    var action = target.getAttribute("data-action");
    var id = target.getAttribute("data-id");

    switch (action) {
      case "select-global-filter":
        uiState.globalFilter =
          target.getAttribute("data-filter") === "favorites"
            ? "favorites"
            : "all";
        uiState.selectedCategoryId = null;
        render();
        break;

      case "select-category":
        if (id) {
          uiState.selectedCategoryId = id;
          render();
        }
        break;

      case "delete-category":
        if (id) {
          event.stopPropagation();
          handleDeleteCategory(id);
        }
        break;

      case "edit-expression":
        if (id) {
          openExpressionModal(id);
        }
        break;

      case "apply-expression":
        if (id) {
          handleApplyExpression(id);
        }
        break;

      case "copy-code":
        if (id) {
          handleCopyCode(id, target);
        }
        break;

      case "delete-expression":
        if (id) {
          handleDeleteExpression(id);
        }
        break;

      case "toggle-favorite":
        if (id) {
          handleToggleFavorite(id);
        }
        break;

      case "grab-from-ae":
        handleGrabFromAE();
        break;

      case "export-library":
        exportLibraryBackup();
        break;

      case "import-library":
        triggerImportLibrary();
        break;

      case "modal-close":
        closeExpressionModal();
        break;

      default:
        break;
    }
  }

  function handleDocumentKeydown(event) {
    if (event.key === "Escape") {
      if (settingsMenu && !settingsMenu.hidden) {
        closeSettingsMenu();
        return;
      }
      if (expressionModal && !expressionModal.hidden) {
        closeExpressionModal();
      }
    }
  }

  function bindEvents() {
    if (btnAddCategory) {
      btnAddCategory.addEventListener("click", handleAddCategory);
    }
    if (btnGrabFromSelection) {
      btnGrabFromSelection.addEventListener("click", handleGrabFromSelection);
    }
    if (btnAddExpression) {
      btnAddExpression.addEventListener("click", function () {
        openExpressionModal(null);
      });
    }
    if (btnSettings) {
      btnSettings.addEventListener("click", function (event) {
        event.stopPropagation();
        toggleSettingsMenu();
      });
    }

    if (searchInputEl) {
      searchInputEl.addEventListener("input", scheduleSearchRender);
    }
    if (expressionForm) {
      expressionForm.addEventListener("submit", handleExpressionFormSubmit);
    }
    if (expressionListEl) {
      expressionListEl.addEventListener("input", handleInlineCodeInput);
      expressionListEl.addEventListener("blur", handleInlineCodeBlur, true);
    }
    if (importFileInput) {
      importFileInput.addEventListener("change", handleImportFileChange);
    }
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleDocumentKeydown);
  }

  bindEvents();
  render();
})();
