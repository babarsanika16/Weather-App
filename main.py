import argparse
import json
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("OPENWEATHER_KEY")
CURRENT_WEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"
FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast"
OWM_GEO_URL = "https://api.openweathermap.org/geo/1.0/direct"
OWM_ZIP_URL = "https://api.openweathermap.org/geo/1.0/zip"
OPEN_METEO_GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
STATIC_DIR = Path(__file__).parent / "static"


def fetch_openweather(url, params):
    """Fetch JSON data from OpenWeatherMap and return (status_code, payload_dict)."""
    if not API_KEY:
        return 500, {"error": "OPENWEATHER_KEY is not configured in .env."}

    query_params = {**params, "appid": API_KEY, "units": "metric"}

    try:
        response = requests.get(url, params=query_params, timeout=10)

        if response.status_code == 404:
            return 404, {"error": "Location not found. Try selecting a nearby village or town from suggestions."}

        if response.status_code == 401:
            return 401, {"error": "Invalid API key or key not activated yet."}

        response.raise_for_status()
        return 200, response.json()

    except requests.exceptions.Timeout:
        return 504, {"error": "Weather service timed out. Please try again."}
    except requests.exceptions.RequestException:
        return 502, {"error": "Network error. Please check your internet connection."}


def search_locations(query_text):
    """Search villages, towns, cities, and Indian PIN codes using Open-Meteo + OpenWeather Geocoding."""
    q = query_text.strip()
    if not q:
        return []

    results = []
    seen = set()

    # 1. Support 6-digit Indian PIN code lookup
    if q.isdigit() and len(q) == 6 and API_KEY:
        try:
            resp = requests.get(OWM_ZIP_URL, params={"zip": f"{q},IN", "appid": API_KEY}, timeout=6)
            if resp.status_code == 200:
                z = resp.json()
                results.append({
                    "name": z.get("name", q),
                    "admin1": "India",
                    "admin2": f"PIN {q}",
                    "country": z.get("country", "IN"),
                    "lat": z["lat"],
                    "lon": z["lon"],
                })
                seen.add((round(z["lat"], 2), round(z["lon"], 2)))
        except requests.exceptions.RequestException:
            pass

    # 2. Open-Meteo Geocoding (excellent coverage for Indian villages, talukas, and small towns)
    try:
        resp = requests.get(
            OPEN_METEO_GEO_URL,
            params={"name": q, "count": 8, "language": "en", "format": "json"},
            timeout=6,
        )
        if resp.status_code == 200:
            for item in resp.json().get("results", []):
                coord_key = (round(item["latitude"], 2), round(item["longitude"], 2))
                if coord_key in seen:
                    continue
                seen.add(coord_key)
                results.append({
                    "name": item.get("name", ""),
                    "admin1": item.get("admin1", ""),
                    "admin2": item.get("admin2", ""),
                    "country": item.get("country_code", ""),
                    "lat": item["latitude"],
                    "lon": item["longitude"],
                })
    except requests.exceptions.RequestException:
        pass

    # 3. Fallback / supplement with OpenWeatherMap Geocoding
    if len(results) < 3 and API_KEY:
        try:
            resp = requests.get(OWM_GEO_URL, params={"q": q, "limit": 5, "appid": API_KEY}, timeout=6)
            if resp.status_code == 200:
                for item in resp.json():
                    coord_key = (round(item["lat"], 2), round(item["lon"], 2))
                    if coord_key in seen:
                        continue
                    seen.add(coord_key)
                    results.append({
                        "name": item.get("name", ""),
                        "admin1": item.get("state", ""),
                        "admin2": "",
                        "country": item.get("country", ""),
                        "lat": item["lat"],
                        "lon": item["lon"],
                    })
        except requests.exceptions.RequestException:
            pass

    return results[:8]


def format_current_weather(data, custom_label=None):
    """Extract structured current weather fields for the frontend."""
    weather_info = data.get("weather", [{}])[0]
    main_info = data.get("main", {})
    wind_info = data.get("wind", {})
    sys_info = data.get("sys", {})
    clouds_info = data.get("clouds", {})

    return {
        "city": custom_label or data.get("name"),
        "station_name": data.get("name"),
        "country": sys_info.get("country", ""),
        "coord": data.get("coord", {}),
        "temp": main_info.get("temp"),
        "feels_like": main_info.get("feels_like"),
        "temp_min": main_info.get("temp_min"),
        "temp_max": main_info.get("temp_max"),
        "humidity": main_info.get("humidity"),
        "pressure": main_info.get("pressure"),
        "weather_main": weather_info.get("main", ""),
        "description": weather_info.get("description", ""),
        "icon": weather_info.get("icon", ""),
        "wind_speed": wind_info.get("speed", 0),
        "wind_deg": wind_info.get("deg", 0),
        "visibility": data.get("visibility", 0),
        "clouds": clouds_info.get("all", 0),
        "sunrise": sys_info.get("sunrise"),
        "sunset": sys_info.get("sunset"),
        "timezone": data.get("timezone", 0),
        "dt": data.get("dt"),
    }


def format_forecast(data):
    """Extract hourly and daily forecast items from OpenWeatherMap 5-day/3-hour response."""
    items = []
    for entry in data.get("list", []):
        weather_info = entry.get("weather", [{}])[0]
        main_info = entry.get("main", {})
        wind_info = entry.get("wind", {})
        items.append({
            "dt": entry.get("dt"),
            "dt_txt": entry.get("dt_txt"),
            "temp": main_info.get("temp"),
            "temp_min": main_info.get("temp_min"),
            "temp_max": main_info.get("temp_max"),
            "humidity": main_info.get("humidity"),
            "pop": round(entry.get("pop", 0) * 100),
            "weather_main": weather_info.get("main", ""),
            "description": weather_info.get("description", ""),
            "icon": weather_info.get("icon", ""),
            "wind_speed": wind_info.get("speed", 0),
        })

    return {
        "city": data.get("city", {}).get("name", ""),
        "timezone": data.get("city", {}).get("timezone", 0),
        "items": items,
    }


class WeatherRequestHandler(BaseHTTPRequestHandler):
    """HTTP handler serving static frontend assets and /api/* weather endpoints."""

    def log_message(self, format, *args):
        print(f"[{self.address_string()}] {format % args}")

    def send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_static_file(self, rel_path):
        target = (STATIC_DIR / rel_path).resolve()
        if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
            self.send_json(404, {"error": "File not found."})
            return

        content_type, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def _extract_location_params(self, query):
        city = (query.get("city") or [""])[0].strip()
        lat = (query.get("lat") or [""])[0].strip()
        lon = (query.get("lon") or [""])[0].strip()
        label = (query.get("label") or [""])[0].strip() or None

        if lat and lon:
            return {"lat": lat, "lon": lon}, label

        if city:
            # Resolve village/town/PIN to exact coordinates first for universal village coverage
            matches = search_locations(city)
            if matches:
                top = matches[0]
                resolved_label = label or top["name"]
                return {"lat": str(top["lat"]), "lon": str(top["lon"])}, resolved_label
            return {"q": city}, label

        return None, None

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/api/search":
            q = (query.get("q") or [""])[0].strip()
            self.send_json(200, {"results": search_locations(q)})
            return

        if path == "/api/weather":
            params, label = self._extract_location_params(query)
            if not params:
                self.send_json(400, {"error": "Please provide a village, city, PIN code, or coordinates."})
                return

            status, data = fetch_openweather(CURRENT_WEATHER_URL, params)
            if status != 200:
                self.send_json(status, data)
                return

            self.send_json(200, format_current_weather(data, custom_label=label))
            return

        if path == "/api/forecast":
            params, _ = self._extract_location_params(query)
            if not params:
                self.send_json(400, {"error": "Please provide a location."})
                return

            status, data = fetch_openweather(FORECAST_URL, params)
            if status != 200:
                self.send_json(status, data)
                return

            self.send_json(200, format_forecast(data))
            return

        if path == "/" or path == "/index.html":
            self.send_static_file("index.html")
            return

        self.send_static_file(path.lstrip("/"))


def run_cli():
    """Original terminal-based Weather App mode."""
    print("\nWelcome to Weather App!")
    print("--------------------------------")

    while True:
        city = input("\nEnter village/city name (or press Enter to exit): ").strip()
        if not city:
            print("Thank you for using Weather App!")
            break

        matches = search_locations(city)
        params = {"lat": matches[0]["lat"], "lon": matches[0]["lon"]} if matches else {"q": city}
        status, data = fetch_openweather(CURRENT_WEATHER_URL, params)
        if status != 200:
            print(f"\n{data.get('error')}")
            continue

        weather = format_current_weather(data, custom_label=matches[0]["name"] if matches else None)
        print("\n========== WEATHER REPORT ==========")
        print("Location:", weather["city"])
        print("Temperature:", weather["temp"], "°C")
        print("Humidity:", weather["humidity"], "%")
        print("Weather:", weather["description"])
        print("Wind Speed:", weather["wind_speed"], "m/s")
        print("====================================")


def run_server(host="127.0.0.1", port=5000):
    """Start the interactive Weather App web server."""
    server = ThreadingHTTPServer((host, port), WeatherRequestHandler)
    print(f"\nKrishiCast Weather App running at http://{host}:{port}")
    print("Press Ctrl+C to stop the server.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Weather App server.")
        server.server_close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="KrishiCast — Interactive Farmer Weather App")
    parser.add_argument("--cli", action="store_true", help="Run in terminal CLI mode")
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", 5000)), help="Web server port")
    args = parser.parse_args()

    if args.cli:
        run_cli()
    else:
        run_server(port=args.port)
