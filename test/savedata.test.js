// Sauvegarde complète (export/import local) : format, exclusions de session, validation à l’import.
var assert = require('assert');
var SaveData = require('../public/js/savedata.js');

var save = SaveData.buildSave({
  records: [{ id: '1' }], elo: { players: {} }, memos: [], settings: { sound: 'vibrate' },
  cid: 'secret-device-id', 'online-session': { code: 'ABCDE' }, 'race-session': {}, 'multi-session': {}
}, 123456);
assert.strictEqual(save.app, 'echecs-sauvegarde');
assert.strictEqual(save.version, 1);
assert.strictEqual(save.exportedAt, 123456);
assert.deepStrictEqual(Object.keys(save.data).sort(), ['elo', 'memos', 'records', 'settings']);
assert.strictEqual(JSON.stringify(save).indexOf('secret-device-id'), -1);
assert.strictEqual(JSON.stringify(save).indexOf('ABCDE'), -1);

var parsed = SaveData.parseSave(JSON.stringify(save));
assert.deepStrictEqual(parsed.data, save.data);

// À l’import aussi : les clés de session et les clés exotiques sont écartées, le reste passe.
parsed = SaveData.parseSave(JSON.stringify({ app: 'echecs-sauvegarde', version: 1, data: { elo: { players: {} }, cid: 'x', 'online-session': {}, 'a b': 1, '../evil': 2 } }));
assert.deepStrictEqual(Object.keys(parsed.data), ['elo']);

// Textes invalides ou étrangers : erreur claire, rien n’est appliqué.
assert.ok(SaveData.parseSave('pas du tout du json').error);
assert.ok(SaveData.parseSave('{"app":"autre","data":{}}').error);
assert.ok(SaveData.parseSave('{"app":"echecs-sauvegarde"}').error);
assert.ok(SaveData.parseSave('').error);
assert.ok(SaveData.parseSave(null).error);

console.log('savedata OK');
