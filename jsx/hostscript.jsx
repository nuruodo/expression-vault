(function () {
  function quoteString(str) {
    if (str === undefined || str === null) {
      str = "";
    }
    return (
      '"' +
      String(str)
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r") +
      '"'
    );
  }

  function reportError(message) {
    return '{"success":false,"error":' + quoteString(message) + "}";
  }

  function getActiveComp() {
    var item = app.project.activeItem;
    if (!item || !(item instanceof CompItem)) {
      return null;
    }
    return item;
  }

  function applyExpressionToSelection(code) {
    app.beginUndoGroup("Expression Vault: Apply Expression");

    try {
      if (code === undefined || code === null || String(code) === "") {
        return reportError("Expression code is empty.");
      }

      var comp = getActiveComp();
      if (!comp) {
        return reportError("Please open a composition in After Effects first.");
      }

      var selectedProps = comp.selectedProperties;
      if (!selectedProps || selectedProps.length === 0) {
        return reportError(
          "Please select one or more properties in the Timeline, then try again."
        );
      }

      var applied = 0;
      var skipped = 0;

      for (var i = 0; i < selectedProps.length; i++) {
        var prop = selectedProps[i];
        try {
          if (prop && prop.canSetExpression) {
            prop.expression = String(code);
            prop.expressionEnabled = true;
            applied++;
          } else {
            skipped++;
          }
        } catch (propError) {
          skipped++;
        }
      }

      if (applied === 0) {
        return reportError(
          "The current selection does not include properties that support expressions."
        );
      }

      return (
        '{"success":true,"applied":' +
        applied +
        ',"skipped":' +
        skipped +
        "}"
      );
    } catch (error) {
      return reportError(error.toString());
    } finally {
      app.endUndoGroup();
    }
  }

  function getExpressionFromSelection() {
    try {
      var comp = getActiveComp();
      if (!comp) {
        return reportError("Please open a composition in After Effects first.");
      }

      var selectedLayers = comp.selectedLayers;
      if (!selectedLayers || selectedLayers.length === 0) {
        return reportError(
          "Please select a layer in the Timeline, then try again."
        );
      }

      var selectedProps = comp.selectedProperties;
      if (!selectedProps || selectedProps.length === 0) {
        return reportError(
          "Please select a property in the Timeline, then try again."
        );
      }

      for (var i = 0; i < selectedProps.length; i++) {
        var prop = selectedProps[i];
        if (!prop || !prop.canSetExpression) {
          continue;
        }

        var expressionText = prop.expression;
        if (
          expressionText === undefined ||
          expressionText === null ||
          String(expressionText) === ""
        ) {
          return reportError(
            "Please select a property with an active expression first."
          );
        }

        return (
          '{"success":true,"code":' + quoteString(String(expressionText)) + "}"
        );
      }

      return reportError(
        "The selected property does not support expressions."
      );
    } catch (error) {
      return reportError(error.toString());
    }
  }

  function grabExpressionFromSelection() {
    return getExpressionFromSelection();
  }

  $.global.applyExpressionToSelection = applyExpressionToSelection;
  $.global.getExpressionFromSelection = getExpressionFromSelection;
  $.global.grabExpressionFromSelection = grabExpressionFromSelection;
})();
