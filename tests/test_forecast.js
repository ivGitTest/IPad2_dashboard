/* Focused forecast rendering tests. Run: node tests/test_forecast.js */
var assert = require('assert');
var fs = require('fs');
var vm = require('vm');
var path = require('path');
var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
var script = html.match(/<script>([\s\S]*)<\/script>/)[1];
var nodes = {};
function node(id) {
  if (!nodes[id]) { nodes[id] = { innerHTML: '', textContent: '', setAttribute: function () {} }; }
  return nodes[id];
}
var context = {
  document: { getElementById: node, body: {}, title: '' },
  elDailyForecast: node('wDailyForecast'), elForecast: node('wForecast'),
  ICONS: { sun: 'SUN', moon: 'MOON', clouds: 'CLOUDS' },
  fmtDeg: function (n) { return String(n).replace('-', '−'); },
  pad2: function (n) { return (n < 10 ? '0' : '') + n; }
};
vm.createContext(context);
vm.runInContext(script.slice(script.indexOf('function renderWeather'), script.indexOf('function fetchWeather')), context);
['elCity', 'elIcon', 'elTempMinus', 'elTempDigits', 'elDesc', 'elFeels', 'elUpd'].forEach(function (key) {
  context[key] = node(key);
});
context.renderWind = context.renderPressure = context.checkStale = function () {};
context.renderWeather({ ok: true, is_day: 1, temp: -23, feels: -30,
  daily_forecast: [
    { date: '2026-12-10', temp: -12 }, { date: '2026-12-11', temp: 0 },
    { date: '2026-12-12', temp: 3 }, { date: '2026-12-13', temp: -5 },
    { date: '2026-12-14', temp: -8 }
  ], forecast: [{ time: '23:00', temp: -23, icon: 'sun', is_day: 0 }] });
assert.strictEqual((node('wDailyForecast').innerHTML.match(/class="f-item"/g) || []).length, 5);
assert.ok(node('wDailyForecast').innerHTML.indexOf('10.12') >= 0);
assert.ok(node('wDailyForecast').innerHTML.indexOf('−12&deg;') >= 0);
assert.ok(node('wForecast').innerHTML.indexOf('MOON') >= 0);
var previous = node('wDailyForecast').innerHTML;
context.renderWeather({ ok: false });
assert.strictEqual(node('wDailyForecast').innerHTML, previous);
context.renderDailyForecast([]);
assert.ok(node('wDailyForecast').innerHTML.indexOf('нет данных') >= 0);
assert.ok(html.indexOf('id="wDailyForecast"') < html.indexOf('id="wForecast"'));
new Function(script);
console.log('Forecast: five daily means, dates, negatives, hourly moon, stale cache and empty state passed.');
