// Appli publique : ancien style sombre uniquement (pas de thème clair), barre de statut iOS peinte
// derrière le fond (viewport-fit=cover + zone de sécurité sur la topbar, déjà dans style.css), et
// cohérence du cache-busting ?v= entre index.html et net.js (peerjs.min.js, convention en tête d'index.html).
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var PUB = path.join(__dirname, '..', 'public');

var html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
assert.ok(/viewport-fit=cover/.test(html), 'viewport-fit=cover absent');
assert.ok(/name="apple-mobile-web-app-status-bar-style" content="black-translucent"/.test(html), 'meta barre de statut absente');
assert.ok(/<meta name="theme-color" content="#1b1d22">/.test(html), 'theme-color unique sombre attendu');
assert.ok(!/theme\.js/.test(html), 'theme.js ne doit plus être chargé (ancien style)');
assert.ok(!fs.existsSync(path.join(PUB, 'js', 'theme.js')), 'fichier js/theme.js absent attendu');

var css = fs.readFileSync(path.join(PUB, 'css', 'style.css'), 'utf8');
assert.ok(/env\(safe-area-inset-top\)/.test(css), 'zone de sécurité absente de style.css');
assert.ok(!/@media \(prefers-color-scheme/.test(css), 'ancien style sombre uniquement (pas de thème clair)');
assert.ok(/data-board-theme="blue"/.test(css) && /data-board-theme="green"/.test(css) && /--sq-l:/.test(css), 'thèmes d’échiquier absents de style.css');

var man = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.json'), 'utf8'));
assert.strictEqual(man.theme_color, '#1b1d22', 'manifest.theme_color sombre attendu');

// Un seul numéro ?v= dans index.html, et le même dans net.js pour peerjs.min.js.
var vs = html.match(/\?v=\d+/g) || [];
assert.ok(vs.length > 10, 'liens ?v= introuvables dans index.html');
vs.forEach(function (v) { assert.strictEqual(v, vs[0], 'numéros ?v= incohérents dans index.html : ' + v); });
var net = fs.readFileSync(path.join(PUB, 'js', 'net.js'), 'utf8');
var peer = /peerjs\.min\.js(\?v=\d+)/.exec(net);
assert.ok(peer, 'peerjs.min.js sans ?v= dans net.js');
assert.strictEqual(peer[1], vs[0], 'le ?v= de net.js doit être celui de index.html');
console.log('public theme OK');
