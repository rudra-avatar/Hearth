# Widget: the clock, the date and the weather

The widget is the group of time, date and weather at the top of the home screen. Find it in **Settings, Widget**. A small live picture of it sits beside the list, so you see each change right away.

![Widget tab with live preview](../screenshots/settings-widget.jpg)

- **Show widget:** switches all of it off if you want a clean screen.
- **Time and date:** 12-hour, 24-hour or the same as the TV; show the date; show AM or PM.
- **Widget look:** size, font (27 typefaces), thickness, position (up-down and left-right, 50 is the middle), alignment (left, centre or right), colour, shadow, backdrop and opacity. A light picture makes white text hard to read: choose a dark colour, a shadow or a backdrop. The *backdrop* is a soft dark or light glow behind the widget that fades out towards its edges; Off, or 5 to 100 percent in steps of 5 (more percent = stronger); it is dark behind light text and light behind dark text. It is Off until you turn it on. *Follow theme* picks a nice colour for each theme.
- **Weather:** off at first. Switch it on, choose **City** and the **temperature unit** (Celsius or Fahrenheit), and choose whether the city name and today's high and low show. Pick a city from the list (grouped by country, up to 50 each), or choose **Search for a city** and type any place.

![Choose a city: the list is grouped by country](../screenshots/cities-thailand.jpg)

![Home with the weather line](../screenshots/home-weather.jpg)

## Date format and weather high and low

- **Widget: date format** chooses how the date under the time is written, for example 13 November, 13.11.2026, 2026-11-13 or Fri 13 Nov. The default is the full date with the weekday.
- **Weather: show today's high and low** adds two small thermometers after the weather: a full one before today's high and an almost empty one before the low (no letters, so it reads in every language).
- **Clock thickness, Date thickness and Weather thickness:** date and weather can follow the clock (*Auto*) or have their own thickness. Every font offers only the thicknesses it really has.

## About the weather and privacy

The weather comes from [Open-Meteo](https://open-meteo.com), a free service with no account. Hearth sends only the place's map position (and the words you type in the city search). It asks a few seconds after Hearth appears and then every 30 minutes while Hearth is in front. The last answer is kept, so the home screen never waits for the internet. An answer older than 6 hours is not shown. It needs the TV to be online.

Some networks block the address of Open-Meteo's main forecast server (`api.open-meteo.com`) while the rest of Open-Meteo stays reachable. When the main server does not answer, Hearth asks two other Open-Meteo servers that give the same forecast (`historical-forecast-api.open-meteo.com`, then `previous-runs-api.open-meteo.com`) and remembers the one that answered, so the next refresh asks it first. Only Open-Meteo is ever asked, and it is sent the same map position.

**Weather: service** chooses where the forecast comes from: **Open-Meteo** (the default, as above) or **MET Norway (yr.no)**, the Norwegian Meteorological Institute's free forecast that yr.no shows. MET Norway also needs no account and gets only the map position (`api.met.no`). It gives hours, not days, so with it *today's high and low* are those of the next 24 hours. The city list and the city search stay the same (the search is Open-Meteo's). A new service is asked at once.
