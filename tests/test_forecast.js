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
  ICONS: { sun: 'SUN', moon: 'MOON', clouds: 'CLOUDS', rain: 'RAIN', snow: 'SNOW' },
  fmtDeg: function (n) { return String(n).replace('-', '−'); },
  pad2: function (n) { return (n < 10 ? '0' : '') + n; }
};
vm.createContext(context);
vm.runInContext(script.slice(script.indexOf('var ICONS'), script.indexOf('// ---------- Погода')), context);
['sun', 'moon', 'clouds', 'rain', 'snow'].forEach(function (key) {
  context.ICONS[key] = key.toUpperCase();
});
vm.runInContext(script.slice(script.indexOf('function renderWeather'), script.indexOf('function fetchWeather')), context);
['elCity', 'elIcon', 'elTempMinus', 'elTempDigits', 'elDesc', 'elFeels', 'elUpd'].forEach(function (key) {
  context[key] = node(key);
});
context.renderWind = context.renderPressure = context.checkStale = function () {};
context.renderWeather({ ok: true, is_day: 1, temp: -23, feels: -30,
  daily_forecast: [
    { date: '2026-12-10', temp: -12, icon: 'sun' }, { date: '2026-12-11', temp: 0, icon: 'rain' },
    { date: '2026-12-12', temp: 3, icon: 'snow' }, { date: '2026-12-13', temp: -5, icon: 'unknown' },
    { date: '2026-12-14', temp: -8 }
  ], forecast: [{ time: '23:00', temp: -23, icon: 'sun', is_day: 0 }] });
assert.strictEqual((node('wDailyForecast').innerHTML.match(/class="f-item"/g) || []).length, 5);
assert.ok(node('wDailyForecast').innerHTML.indexOf('10.12') >= 0);
assert.ok(node('wDailyForecast').innerHTML.indexOf('−12&deg;') >= 0);
var daily = node('wDailyForecast').innerHTML;
assert.ok(daily.indexOf('<div class="f-day"><span class="f-weekday">ЧТ</span> 10.12</div>') >= 0);
assert.strictEqual((daily.match(/class="f-icon"/g) || []).length, 5);
assert.ok(/f-day"><span class="f-weekday">ЧТ<\/span> 10\.12<\/div><div class="f-icon"[^>]*>SUN<\/div><div class="f-temp">−12&deg;/.test(daily));
assert.ok(daily.indexOf('RAIN') >= 0 && daily.indexOf('SNOW') >= 0);
assert.strictEqual((daily.match(/CLOUDS/g) || []).length, 2);
assert.ok(daily.indexOf('MOON') < 0); // Full-day forecast stays a daytime symbol.
assert.ok(node('wForecast').innerHTML.indexOf('MOON') >= 0);
var previous = node('wDailyForecast').innerHTML;
context.renderWeather({ ok: false });
assert.strictEqual(node('wDailyForecast').innerHTML, previous);
context.renderDailyForecast([]);
assert.ok(node('wDailyForecast').innerHTML.indexOf('нет данных') >= 0);
assert.ok(html.indexOf('id="wDailyForecast"') < html.indexOf('id="wForecast"'));
assert.ok(html.indexOf('5 дней · средняя за сутки') < 0);
assert.ok(html.indexOf('Ближайшие 4 часа') < 0);
assert.ok(html.indexOf('aria-label="Прогноз на 5 дней"') >= 0);
assert.ok(html.indexOf('aria-label="Прогноз на 4 часа"') >= 0);
new Function(script);
console.log('Forecast: five daily means, dates, negatives, hourly moon, stale cache and empty state passed.');
