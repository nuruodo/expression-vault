/* Minimal CSInterface shim for Adobe CEP ExtendScript bridge. */
function CSInterface() {}

CSInterface.prototype.evalScript = function (script, callback) {
  if (callback === null || callback === undefined) {
    callback = function () {};
  }
  if (window.__adobe_cep__) {
    window.__adobe_cep__.evalScript(script, callback);
  } else {
    callback("EvalScript error.");
  }
};
