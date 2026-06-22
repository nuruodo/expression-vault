(function () {
  "use strict";

  var csInterface = typeof CSInterface !== "undefined" ? new CSInterface() : null;

  function escapeForExtendScript(value) {
    return String(value)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  }

  function parseHostResult(raw) {
    if (!raw || raw === "EvalScript error.") {
      return {
        success: false,
        error:
          "Could not communicate with After Effects. Ensure the host script is loaded.",
      };
    }

    try {
      return JSON.parse(raw);
    } catch (error) {
      return {
        success: false,
        error: raw,
      };
    }
  }

  function evalHost(script, callback) {
    if (!csInterface || !window.__adobe_cep__) {
      callback(
        JSON.stringify({
          success: false,
          error: "Expression Vault must be run inside After Effects.",
        })
      );
      return;
    }

    csInterface.evalScript(script, function (result) {
      callback(result || "");
    });
  }

  function applyExpressionToSelection(code, callback) {
    evalHost(
      'applyExpressionToSelection("' + escapeForExtendScript(code) + '")',
      function (raw) {
        callback(parseHostResult(raw));
      }
    );
  }

  function getExpressionFromSelection(callback) {
    evalHost("grabExpressionFromSelection()", function (raw) {
      callback(parseHostResult(raw));
    });
  }

  window.HostBridge = {
    applyExpressionToSelection: applyExpressionToSelection,
    getExpressionFromSelection: getExpressionFromSelection,
    grabExpressionFromSelection: getExpressionFromSelection,
    isAvailable: function () {
      return Boolean(csInterface && window.__adobe_cep__);
    },
  };
})();
