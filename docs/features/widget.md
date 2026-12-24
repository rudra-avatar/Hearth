# Widget: clock, date and weather

**Settings, Widget.** A live preview sits beside the list.

![Widget settings](../screenshots/settings-widget.jpg)

**Show widget** switches all of it off.

## Time and date

12-hour, 24-hour or the TV's setting. Show or hide the date and AM/PM, and pick the **date format**.

## Appearance

- **Size, font** (27 typefaces) and **thickness**. Date and weather can follow the clock (*Auto*).
- **Position** (50 is the middle) and **alignment**.
- **Colour, shadow, opacity** and **backdrop** (a soft glow behind the widget, off by default). These help on light pictures.

## Weather

Off by default. Switch it on, then choose:

| Row | What it does |
|---|---|
| **Weather: city** | From a list, by **Search for a city**, or from a custom theme |
| **Weather: temperature unit** | Celsius or Fahrenheit |
| **Weather: show the city name** | On or off |
| **Weather: show today's high and low** | Two small thermometers |
| **Weather: service** | **Open-Meteo** (default) or **MET Norway (yr.no)** |

With MET Norway, high and low cover the next 24 hours.

![Choose a city](../screenshots/cities-thailand.jpg)

![Home with weather](../screenshots/home-weather.jpg)

## Privacy

Both services are free and need no account. Hearth sends only the city's map position and what you type in the city search (searches use Open-Meteo). It asks shortly after it appears, then every 30 minutes while in front. A reading older than 6 hours is hidden.

??? note "Blocked networks and older TVs"
    If Open-Meteo's main server does not answer, Hearth tries two other Open-Meteo servers.

    If an older TV cannot make a secure connection, Hearth uses the TV's own `curl` or `wget` (rooted). The last-resort attempts skip the certificate check, which is acceptable for public weather numbers.
