// og-meta.js — ajusta og:image/url/tw a la origin del despliegue en runtime
(function() {
  try {
    var origin = window.location.origin;
    if (origin && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
      var fullImg = origin + '/og-image.png';
      var ogImg = document.querySelector('meta[property="og:image"]');
      var ogSec = document.querySelector('meta[property="og:image:secure_url"]');
      var twImg = document.querySelector('meta[name="twitter:image"]');
      var ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogImg) ogImg.setAttribute('content', fullImg);
      if (ogSec) ogSec.setAttribute('content', fullImg);
      if (twImg) twImg.setAttribute('content', fullImg);
      if (ogUrl) ogUrl.setAttribute('content', origin + window.location.pathname);
    }
  } catch (e) {}
})();
