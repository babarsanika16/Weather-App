import os
import requests
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("OPENWEATHER_KEY")

BASE_URL = "https://api.openweathermap.org/data/2.5/weather"


def get_weather(city):

    params = {
        "q": city,
        "appid": API_KEY,
        "units": "metric"
    }

    try:
        response = requests.get(
            BASE_URL,
            params=params,
            timeout=10
        )

        if response.status_code == 404:
            print("\nCity not found. Please try again.")
            return

        if response.status_code == 401:
            print("\nInvalid API key or key not activated.")
            return

        response.raise_for_status()

        data = response.json()

        print("\n========== WEATHER REPORT ==========")
        print("City:", data.get("name"))
        print("Temperature:", data.get("main", {}).get("temp"), "°C")
        print("Humidity:", data.get("main", {}).get("humidity"), "%")
        print("Weather:", data.get("weather", [{}])[0].get("description"))
        print("Wind Speed:", data.get("wind", {}).get("speed"), "m/s")
        print("====================================")

    except requests.exceptions.RequestException:
        print("\nNetwork error. Please check your internet connection.")


print("\nWelcome to Weather App!")
print("--------------------------------")

while True:

    city = input("\nEnter city name (or press Enter to exit): ").strip()

    if not city:
        print("Thank you for using Weather App!")
        break

    get_weather(city)