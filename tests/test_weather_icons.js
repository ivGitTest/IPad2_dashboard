/* Full icon library and real renderer contract. */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var child = require('child_process');
var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var nodes = {};
function node(id) {
  if (!nodes[id]) { nodes[id] = { innerHTML: '', textContent: '', attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; } }; }
  return nodes[id];
}
var c = { document: { getElementById: node, body: {}, title: '' },
  pad2: function (n) { return (n < 10 ? '0' : '') + n; },
  renderWind: function () {}, renderPressure: function () {}, checkStale: function () {}, geoLat: null };
vm.createContext(c);
vm.runInContext(script.slice(script.indexOf('var ICONS'), script.indexOf('// ---------- Погода')), c);
['elCity', 'elIcon', 'elTempMinus', 'elTempDigits', 'elDesc', 'elFeels', 'elUpd', 'elForecast', 'elDailyForecast'].forEach(function (key) { c[key] = node(key); });
vm.runInContext(script.slice(script.indexOf('function fmtDeg'), script.indexOf('function fetchWeather')), c);
var symbols = JSON.parse(child.execFileSync('python3', ['-c', 'import json, server; print(json.dumps(list(server.SYMBOLS.values())))'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
var seen = {};
symbols.forEach(function (entry) {
  var key = entry[0];
  assert.ok(c.ICONS[key], 'Missing icon: ' + key);
  assert.strictEqual(c.ICON_LABELS[key], entry[1], 'Server/client label mismatch: ' + key);
  assert.ok(!seen[c.ICONS[key]], 'Visually identical SVG: ' + key);
  seen[c.ICONS[key]] = true;
  [0, 1].forEach(function (day) {
    var selected = c.weatherIconKey(key, day);
    assert.ok(c.ICONS[selected]);
    c.renderWeather({ ok: true, icon: key, desc: entry[1], is_day: day, temp: -2, feels: -5 });
    assert.strictEqual(c.elIcon.innerHTML, c.ICONS[selected]);
    assert.ok(c.elIcon.attrs['aria-label']);
    c.renderForecast([{ time: '12:00', temp: 1, icon: key, is_day: day }]);
    assert.ok(c.elForecast.innerHTML.indexOf(c.ICONS[selected]) >= 0);
    assert.ok(c.elForecast.innerHTML.indexOf('role="img" aria-label="') >= 0);
  });
  c.renderDailyForecast([{ date: '2026-12-10', temp: -2, icon: key }]);
  assert.ok(c.elDailyForecast.innerHTML.indexOf(c.ICONS[key]) >= 0, 'Daily fallback: ' + key);
});
['sun', 'fair', 'partlycloudy', 'rainshowers', 'lightssnowshowersandthunder'].forEach(function (key) {
  assert.notStrictEqual(c.weatherIconKey(key, 0), c.weatherIconKey(key, 1));
});
['clouds', 'fog', 'rain', 'snow', 'sleetandthunder'].forEach(function (key) {
  assert.strictEqual(c.weatherIconKey(key, 0), key);
});
['unknown', 'constructor', '__proto__', undefined].forEach(function (key) {
  assert.strictEqual(c.weatherIconKey(key, 1), 'clouds');
});
console.log('Weather icons: ' + symbols.length + ' distinct conditions, day/night, all three renderers, accessible labels and fallbacks passed.');
