"""Daily forecast behavior. Run: python3 -m unittest -v tests.test_daily_forecast."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import server


class DailyForecastTests(unittest.TestCase):
    def entry(self, dt, temp):
        return {"time": dt.isoformat(), "data": {"instant": {"details": {
            "air_temperature": temp,
        }}}}

    def test_next_five_full_local_days_and_weighted_mean(self):
        start = datetime(2026, 12, 9, tzinfo=server.MSK)
        # Uneven resolution: a plain sample mean would be biased toward 0.
        series = []
        for day in range(7):
            for hour, temp in ((0, 0), (1, 0), (6, 12), (12, 12), (18, 12)):
                series.append(self.entry(start + timedelta(days=day, hours=hour), temp))
        result = server.parse_daily_forecast(series, start + timedelta(hours=23))
        self.assertEqual([item["date"] for item in result],
                         ["2026-12-%02d" % day for day in range(10, 15)])
        self.assertEqual([item["temp"] for item in result], [9] * 5)

    def test_boundary_interpolation_and_negative_temperature(self):
        start = datetime(2026, 12, 10, tzinfo=server.MSK)
        series = [self.entry(start + timedelta(hours=h), -10 + h / 3)
                  for h in range(-3, 28, 6)]
        self.assertEqual(server.parse_daily_forecast(series, start - timedelta(hours=1)),
                         [{"date": "2026-12-10", "temp": -6, "icon": "clouds"}])

    def test_icon_uses_nearest_local_noon_not_night_or_next_day(self):
        start = datetime(2026, 12, 10, tzinfo=server.MSK)
        series = [self.entry(start + timedelta(hours=h), -6) for h in range(0, 25, 6)]
        for entry, symbol in zip(series, ("clearsky_night", "cloudy", "snow", "rain", "clearsky_day")):
            entry["data"]["next_6_hours"] = {"summary": {"symbol_code": symbol}}
        self.assertEqual(server.parse_daily_forecast(series, start - timedelta(hours=1)),
                         [{"date": "2026-12-10", "temp": -6, "icon": "snow"}])
        # Six-hourly UTC data need not include local noon: choose the nearest sample.
        shifted = [self.entry(start + timedelta(hours=h), 2) for h in range(-3, 28, 6)]
        shifted[2]["data"]["next_6_hours"] = {"summary": {"symbol_code": "clearsky_day"}}
        self.assertEqual(server.parse_daily_forecast(shifted, start - timedelta(hours=1))[0]["icon"], "sun")

    def test_empty_incomplete_and_invalid_data(self):
        start = datetime(2026, 12, 9, tzinfo=server.MSK)
        for series in ([], [self.entry(start, 1)],
                       [self.entry(start + timedelta(days=d), None) for d in range(3)],
                       [self.entry(start + timedelta(days=d), float("nan")) for d in range(3)],
                       [self.entry(start + timedelta(days=d), 5) for d in range(3)]):
            with self.subTest(series=series):
                self.assertEqual(server.parse_daily_forecast(series, start), [])

    def test_fetch_publishes_daily_forecast_and_preserves_it_offline(self):
        class Clock(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime(2026, 12, 9, 20, 35, tzinfo=timezone.utc)

        start = datetime(2026, 12, 9, tzinfo=server.MSK)
        series = [self.entry(start + timedelta(hours=h), -12) for h in range(0, 169, 6)]
        for entry in series:
            entry["data"]["instant"]["details"].update(
                wind_speed=2, air_pressure_at_sea_level=1000)
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps({
            "properties": {"timeseries": series},
        }).encode()
        with patch.object(server, "_cache", {"ok": False}), patch.object(server, "datetime", Clock):
            with patch("urllib.request.urlopen", return_value=response):
                server.fetch_weather()
            self.assertTrue(server._cache["ok"])
            daily = server._cache["daily_forecast"]
            self.assertEqual(len(daily), 5)
            self.assertEqual(daily[0], {"date": "2026-12-10", "temp": -12, "icon": "clouds"})
            self.assertTrue(all(item["temp"] == -12 for item in daily))
            with patch("urllib.request.urlopen", side_effect=OSError("offline")):
                server.fetch_weather()
            self.assertEqual(server._cache["daily_forecast"], daily)


if __name__ == "__main__":
    unittest.main()
