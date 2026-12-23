// Appli publique : style iOS clair/sombre suivi du système, barre de statut iOS peinte derrière le fond
// (viewport-fit=cover + zones de sécurité, theme.js choisit le style de la barre selon le thème),
// et cohérence du cache-busting ?v= entre index.html et net.js (peerjs.min.js, convention en tête d'index.html).
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var PUB = path.join(__dirname, '..', 'public');

var html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
assert.ok(/viewport-fit=cover/.test(html), 'viewport-fit=cover absent');
assert.ok(/name="apple-mobile-web-app-status-bar-style"/.test(html), 'meta barre de statut absente');
assert.ok(/name="theme-color"[^>]*media="\(prefers-color-scheme: light\)"[^>]*content="#f9f9f9"/.test(html), 'theme-color clair absent');
assert.ok(/name="theme-color"[^>]*media="\(prefers-color-scheme: dark\)"[^>]*content="#1c1c1e"/.test(html), 'theme-color sombre absent');
assert.ok(/<script src="js\/theme\.js\?v=\d+"><\/script>/.test(html), 'theme.js absent de index.html');
assert.ok(html.indexOf('apple-mobile-web-app-status-bar-style') < html.indexOf('js/theme.js'), 'theme.js doit suivre la meta barre de statut');
assert.ok(fs.existsSync(path.join(PUB, 'js', 'theme.js')), 'fichier js/theme.js absent');

var theme = fs.readFileSync(path.join(PUB, 'js', 'theme.js'), 'utf8');
assert.ok(/prefers-color-scheme: light/.test(theme), 'theme.js ne suit pas le thème du système');
assert.ok(/'default'/.test(theme) && /'black-translucent'/.test(theme), 'theme.js ne choisit pas les deux styles de barre');

var css = fs.readFileSync(path.join(PUB, 'css', 'style.css'), 'utf8');
assert.ok(/@media \(prefers-color-scheme: light\)/.test(css), 'thème clair absent de style.css');
assert.ok(/--nav:rgba\(249,249,249,\.82\)/.test(css), 'barre de navigation claire absente de style.css');
assert.ok(/env\(safe-area-inset-top\)/.test(css), 'zone de sécurité absente de style.css');

var man = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.json'), 'utf8'));
assert.strictEqual(man.theme_color, '#1c1c1e', 'manifest.theme_color doit suivre la barre sombre');

// Un seul numéro ?v= dans index.html, et le même dans net.js pour peerjs.min.js.
var vs = html.match(/\?v=\d+/g) || [];
assert.ok(vs.length > 10, 'liens ?v= introuvables dans index.html');
vs.forEach(function (v) { assert.strictEqual(v, vs[0], 'numéros ?v= incohérents dans index.html : ' + v); });
var net = fs.readFileSync(path.join(PUB, 'js', 'net.js'), 'utf8');
var peer = /peerjs\.min\.js(\?v=\d+)/.exec(net);
assert.ok(peer, 'peerjs.min.js sans ?v= dans net.js');
assert.strictEqual(peer[1], vs[0], 'le ?v= de net.js doit être celui de index.html');
console.log('public theme OK');
