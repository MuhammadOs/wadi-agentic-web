// Sets the page language and direction before the page paints, so Arabic visitors never
// see a flash of the English layout. Loaded as a classic script in <head>.
(function setLanguage() {
  var lang = "en";
  try {
    var saved = localStorage.getItem("agentify.lang");
    if (saved === "ar" || saved === "en") {
      lang = saved;
    } else if ((navigator.language || "").toLowerCase().indexOf("ar") === 0) {
      lang = "ar";
    }
  } catch (error) {
    // Storage blocked: keep English.
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
})();
