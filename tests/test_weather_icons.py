"""Full MET Norway symbol coverage without live network access."""
import unittest
from datetime import datetime, timedelta

import server


# Source: metno/weathericons weather/README.md (Locationforecast 2.0).
CONDITIONS = """clearsky fair partlycloudy cloudy fog
lightrain rain heavyrain lightrainshowers rainshowers heavyrainshowers
lightsleet sleet heavysleet lightsleetshowers sleetshowers heavysleetshowers
lightsnow snow heavysnow lightsnowshowers snowshowers heavysnowshowers
lightrainandthunder rainandthunder heavyrainandthunder
lightrainshowersandthunder rainshowersandthunder heavyrainshowersandthunder
lightsleetandthunder sleetandthunder heavysleetandthunder
lightssleetshowersandthunder sleetshowersandthunder heavysleetshowersandthunder
lightsnowandthunder snowandthunder heavysnowandthunder
lightssnowshowersandthunder snowshowersandthunder heavysnowshowersandthunder""".split()


class WeatherIconTests(unittest.TestCase):
    def test_every_condition_has_a_distinct_icon_and_description(self):
        icons = []
        for code in CONDITIONS:
            with self.subTest(code=code):
                icon, desc = server.map_symbol(code)
                self.assertNotEqual(desc, "Облачно")
                expected = {"clearsky": "sun", "cloudy": "clouds"}.get(code, code)
                self.assertEqual(icon, expected)
                for suffix in ("_day", "_night", "_polartwilight"):
                    self.assertEqual(server.map_symbol(code + suffix), (icon, desc))
                icons.append(icon)
        self.assertEqual(len(set(icons)), len(CONDITIONS))

    def test_unknown_symbols_remain_cloudy(self):
        for code in ("", "unknown_day", "unknownandthunder_night"):
            self.assertEqual(server.map_symbol(code), ("clouds", "Облачно"))

    def test_polar_twilight_uses_solar_day_fallback(self):
        self.assertEqual(server.split_symbol("fair_polartwilight"), ("fair", None))

    def test_hourly_and_daily_preserve_condition(self):
        start = datetime(2026, 12, 10, tzinfo=server.MSK)
        for code in CONDITIONS:
            with self.subTest(code=code):
                series = [{"time": (start + timedelta(hours=h)).isoformat(), "data": {
                    "instant": {"details": {"air_temperature": -2}},
                    "next_1_hours": {"summary": {"symbol_code": code + "_day"}},
                }} for h in range(25)]
                expected = server.map_symbol(code)[0]
                self.assertEqual(server.parse_forecast(series, start)[0]["icon"], expected)
                self.assertEqual(server.parse_daily_forecast(series, start - timedelta(hours=1))[0]["icon"], expected)


if __name__ == "__main__":
    unittest.main()
