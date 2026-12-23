(function () {
  'use strict';

  // iOS ne fait pas suivre la barre de statut (heure, batterie) par prefers-color-scheme : on choisit
  // le style selon le thème du système. Clair : « default » (texte foncé). Sombre : « black-translucent »
  // (texte clair, fond transparent : la barre prend alors la couleur du fond peint derrière, grâce à
  // viewport-fit=cover et aux zones de sécurité dans css/style.css).
  var mq = window.matchMedia('(prefers-color-scheme: light)');
  function apply() {
    var m = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (m) m.setAttribute('content', mq.matches ? 'default' : 'black-translucent');
  }
  apply();
  if (mq.addEventListener) mq.addEventListener('change', apply);
  else if (mq.addListener) mq.addListener(apply);
})();
