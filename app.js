const RECENT_KEY = "skycast_recent_cities";

const state = {
  unit: "C",
  activeTab: "hourly",
  currentWeather: null,
  forecast: null,
  lastQuery: null,
  recentCities: JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"),
};

const els = {
  searchForm: document.getElementById("search-form"),
  cityInput: document.getElementById("city-input"),
  clearInput: document.getElementById("clear-input"),
  geoBtn: document.getElementById("geo-btn"),
  refreshBtn: document.getElementById("refresh-btn"),
  unitBtns: document.querySelectorAll(".unit-btn"),
  tabBtns: document.querySelectorAll(".tab-btn"),
  recentChips: document.getElementById("recent-chips"),
  statusBanner: document.getElementById("status-banner"),
  emptyState: document.getElementById("empty-state"),
  dashboard: document.getElementById("weather-dashboard"),
  weatherFx: document.getElementById("weather-fx"),

  cityName: document.getElementById("city-name"),
  countryBadge: document.getElementById("country-badge"),
  localTime: document.getElementById("local-time"),
  mainTemp: document.getElementById("main-temp"),
  weatherDesc: document.getElementById("weather-desc"),
  feelsLike: document.getElementById("feels-like"),
  highLow: document.getElementById("high-low"),
  weatherIcon: document.getElementById("weather-icon"),

  humidityVal: document.getElementById("humidity-val"),
  humidityBar: document.getElementById("humidity-bar"),
  humidityNote: document.getElementById("humidity-note"),
  windVal: document.getElementById("wind-val"),
  windArrow: document.getElementById("wind-arrow"),
  windDir: document.getElementById("wind-dir"),
  pressureVal: document.getElementById("pressure-val"),
  visibilityVal: document.getElementById("visibility-val"),
  cloudsVal: document.getElementById("clouds-val"),
  sunriseVal: document.getElementById("sunrise-val"),
  sunsetVal: document.getElementById("sunset-val"),
  forecastList: document.getElementById("forecast-list"),
};

function formatTemp(tempC) {
  if (tempC === null || tempC === undefined) return "—";
  const val = state.unit === "F" ? (tempC * 9) / 5 + 32 : tempC;
  return `${Math.round(val)}°${state.unit}`;
}

function formatWind(speedMs) {
  if (state.unit === "F") {
    return `${(speedMs * 2.237).toFixed(1)} mph`;
  }
  return `${(speedMs * 3.6).toFixed(1)} km/h`;
}

function getWindDirection(deg = 0) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

function formatCityTime(unixUtc, timezoneOffsetSec, options) {
  const date = new Date((unixUtc + timezoneOffsetSec) * 1000);
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(date);
}

function getHumidityNote(humidity) {
  if (humidity < 30) return "Dry air";
  if (humidity <= 60) return "Comfortable";
  if (humidity <= 80) return "Slightly humid";
  return "Very humid";
}

function showStatus(message, type = "loading") {
  els.statusBanner.classList.remove("hidden", "error");
  if (type === "error") {
    els.statusBanner.classList.add("error");
    els.statusBanner.textContent = message;
  } else {
    els.statusBanner.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${message}</span>`;
  }
}

function hideStatus() {
  els.statusBanner.classList.add("hidden");
}

function applyTheme(weatherMain, iconCode) {
  const isNight = iconCode.endsWith("n");
  const main = weatherMain.toLowerCase();

  document.body.className = "";
  let theme = "theme-clear-day";

  if (main.includes("thunder")) theme = "theme-storm";
  else if (main.includes("rain") || main.includes("drizzle")) theme = "theme-rain";
  else if (main.includes("snow")) theme = "theme-snow";
  else if (main.includes("mist") || main.includes("fog") || main.includes("haze")) theme = "theme-mist";
  else if (main.includes("cloud")) theme = "theme-clouds";
  else if (isNight) theme = "theme-clear-night";

  document.body.classList.add(theme);
  renderWeatherFx(theme);
}

function renderWeatherFx(theme) {
  els.weatherFx.innerHTML = "";
  let count = 0;
  let cls = "";

  if (theme === "theme-rain" || theme === "theme-storm") {
    count = 36;
    cls = "raindrop";
  } else if (theme === "theme-snow") {
    count = 28;
    cls = "snowflake";
  } else if (theme === "theme-clear-night") {
    count = 35;
    cls = "star";
  }

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement("span");
    el.className = cls;
    el.style.left = `${Math.random() * 100}%`;
    if (cls === "star") {
      el.style.top = `${Math.random() * 70}%`;
      el.style.animationDelay = `${Math.random() * 3}s`;
    } else {
      el.style.animationDuration = `${(cls === "raindrop" ? 0.7 : 3) + Math.random() * 1.5}s`;
      el.style.animationDelay = `${Math.random() * 2}s`;
    }
    els.weatherFx.appendChild(el);
  }
}

function saveRecentCity(city) {
  if (!city) return;
  const filtered = state.recentCities.filter((c) => c.toLowerCase() !== city.toLowerCase());
  state.recentCities = [city, ...filtered].slice(0, 5);
  localStorage.setItem(RECENT_KEY, JSON.stringify(state.recentCities));
  renderRecentChips();
}

function renderRecentChips() {
  els.recentChips.innerHTML = "";
  if (state.recentCities.length === 0) return;

  const label = document.createElement("span");
  label.className = "chips-label";
  label.textContent = "Recent:";
  els.recentChips.appendChild(label);

  state.recentCities.forEach((city) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = city;
    btn.addEventListener("click", () => loadWeather({ city }));
    els.recentChips.appendChild(btn);
  });

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "chip chip-clear";
  clearBtn.textContent = "Clear";
  clearBtn.addEventListener("click", () => {
    state.recentCities = [];
    localStorage.removeItem(RECENT_KEY);
    renderRecentChips();
  });
  els.recentChips.appendChild(clearBtn);
}

function renderCurrentWeather() {
  const w = state.currentWeather;
  if (!w) return;

  els.emptyState.classList.add("hidden");
  els.dashboard.classList.remove("hidden");

  els.cityName.textContent = w.city;
  els.countryBadge.textContent = w.country || "—";
  els.localTime.textContent = formatCityTime(w.dt, w.timezone, {
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
  });

  els.mainTemp.textContent = formatTemp(w.temp);
  els.weatherDesc.textContent = w.description;
  els.feelsLike.textContent = `Feels like ${formatTemp(w.feels_like)}`;
  els.highLow.textContent = `H: ${formatTemp(w.temp_max)} · L: ${formatTemp(w.temp_min)}`;

  els.weatherIcon.src = `https://openweathermap.org/img/wn/${w.icon}@4x.png`;
  els.weatherIcon.alt = w.description;

  els.humidityVal.textContent = `${w.humidity}%`;
  els.humidityBar.style.width = `${Math.min(100, Math.max(0, w.humidity))}%`;
  els.humidityNote.textContent = getHumidityNote(w.humidity);

  els.windVal.textContent = formatWind(w.wind_speed);
  els.windArrow.style.transform = `rotate(${w.wind_deg}deg)`;
  els.windDir.textContent = `Direction: ${getWindDirection(w.wind_deg)} (${w.wind_deg}°)`;

  els.pressureVal.textContent = `${w.pressure} hPa`;
  els.visibilityVal.textContent = `Visibility: ${(w.visibility / 1000).toFixed(1)} km`;
  els.cloudsVal.textContent = `Cloudiness: ${w.clouds}%`;

  els.sunriseVal.textContent = formatCityTime(w.sunrise, w.timezone, {
    hour: "numeric",
    minute: "2-digit",
  });
  els.sunsetVal.textContent = formatCityTime(w.sunset, w.timezone, {
    hour: "numeric",
    minute: "2-digit",
  });

  applyTheme(w.weather_main, w.icon);
}

function buildDailySummaries(items, timezoneOffset) {
  const byDay = new Map();

  items.forEach((item) => {
    const dayKey = formatCityTime(item.dt, timezoneOffset, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, []);
    }
    byDay.get(dayKey).push(item);
  });

  return Array.from(byDay.values())
    .slice(0, 5)
    .map((slots) => {
      const minTemp = Math.min(...slots.map((s) => s.temp_min));
      const maxTemp = Math.max(...slots.map((s) => s.temp_max));
      const midSlot = slots[Math.floor(slots.length / 2)];
      return {
        label: formatCityTime(midSlot.dt, timezoneOffset, { weekday: "short", day: "numeric" }),
        icon: midSlot.icon,
        description: midSlot.description,
        tempLabel: `${formatTemp(maxTemp)} / ${formatTemp(minTemp)}`,
        sub: `${midSlot.description}`,
      };
    });
}

function renderForecast() {
  const f = state.forecast;
  els.forecastList.innerHTML = "";
  if (!f || !f.items || f.items.length === 0) {
    els.forecastList.innerHTML = `<p class="metric-note">Forecast unavailable right now.</p>`;
    return;
  }

  let cards = [];
  if (state.activeTab === "hourly") {
    cards = f.items.slice(0, 8).map((item) => ({
      label: formatCityTime(item.dt, f.timezone, { hour: "numeric", minute: "2-digit" }),
      icon: item.icon,
      description: item.description,
      tempLabel: formatTemp(item.temp),
      sub: item.pop > 0 ? `💧 ${item.pop}%` : item.description,
    }));
  } else {
    cards = buildDailySummaries(f.items, f.timezone);
  }

  cards.forEach((card) => {
    const el = document.createElement("div");
    el.className = "forecast-item";
    el.innerHTML = `
      <span class="forecast-time">${card.label}</span>
      <img src="https://openweathermap.org/img/wn/${card.icon}@2x.png" alt="${card.description}" />
      <span class="forecast-temp">${card.tempLabel}</span>
      <span class="forecast-sub">${card.sub}</span>
    `;
    els.forecastList.appendChild(el);
  });
}

async function loadWeather(query) {
  state.lastQuery = query;
  const params = new URLSearchParams(query);
  showStatus("Fetching live weather...");

  try {
    const [weatherRes, forecastRes] = await Promise.all([
      fetch(`/api/weather?${params.toString()}`),
      fetch(`/api/forecast?${params.toString()}`),
    ]);

    const weatherData = await weatherRes.json();
    if (!weatherRes.ok) {
      showStatus(weatherData.error || "Unable to fetch weather.", "error");
      return;
    }

    state.currentWeather = weatherData;
    state.forecast = forecastRes.ok ? await forecastRes.json() : null;

    hideStatus();
    saveRecentCity(weatherData.city);
    renderCurrentWeather();
    renderForecast();
  } catch {
    showStatus("Could not reach the local server. Make sure main.py is running.", "error");
  }
}

// Event Listeners
els.searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const city = els.cityInput.value.trim();
  if (city) loadWeather({ city });
});

els.cityInput.addEventListener("input", () => {
  els.clearInput.classList.toggle("hidden", !els.cityInput.value);
});

els.clearInput.addEventListener("click", () => {
  els.cityInput.value = "";
  els.clearInput.classList.add("hidden");
  els.cityInput.focus();
});

document.querySelectorAll(".quick-picks .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const city = chip.dataset.city;
    els.cityInput.value = city;
    els.clearInput.classList.remove("hidden");
    loadWeather({ city });
  });
});

els.geoBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showStatus("Geolocation is not supported by your browser.", "error");
    return;
  }
  showStatus("Detecting your location...");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      loadWeather({
        lat: pos.coords.latitude.toFixed(4),
        lon: pos.coords.longitude.toFixed(4),
      });
    },
    () => {
      showStatus("Location permission denied. Please search for a city instead.", "error");
    }
  );
});

els.refreshBtn.addEventListener("click", () => {
  if (state.lastQuery) loadWeather(state.lastQuery);
});

els.unitBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.unit = btn.dataset.unit;
    els.unitBtns.forEach((b) => b.classList.toggle("active", b === btn));
    if (state.currentWeather) {
      renderCurrentWeather();
      renderForecast();
    }
  });
});

els.tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.activeTab = btn.dataset.tab;
    els.tabBtns.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    renderForecast();
  });
});

// Initialize
renderRecentChips();
if (state.recentCities.length > 0) {
  loadWeather({ city: state.recentCities[0] });
}
