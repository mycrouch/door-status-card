# Door Status Card

A Home Assistant Lovelace card for doors and motion sensors. Each door is one tile that also covers its security screen and lock, so a door with a screen and a smart lock takes one tile instead of three. Motion sensors sit underneath with when they last fired and a strip of the last 24 hours of activity.

| Wide column | Narrow column or phone |
| --- | --- |
| ![Wide](images/wide.png) | ![Narrow](images/narrow.png) |

## Features

- **Door drawings.** Closed doors are drawn shut in green. An open door is drawn swung open: blue when its security screen is shut, red when there's no screen or the screen is open too. A garage door gets its own drawing.
- **How long it's been open.** Open doors show the time since they opened.
- **Screens and locks on the same tile.** "screen shut" or "screen open" and "locked" or "unlocked" sit under the door's state; an unlocked lock or an open screen behind a closed door shows in amber.
- **Summary.** The header reads All closed, "2 open behind screens", or "1 open", coloured to match.
- **Motion.** Each sensor shows how long ago it last saw motion ("now" while it's active, with the tile highlighted) and a strip of when it was active over the history window, from the recorder's history.
- **Batteries.** One line, "Batteries OK", unless something is low, when it names it. Battery entities can be percentage sensors or low-battery binary sensors.
- **Adapts to the column.** Two or more tiles across in wide columns, two across on phones.
- **Tap for detail.** Each tile opens its sensor.
- **GUI editor** with add, remove and reorder for doors and motion sensors.

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add `https://github.com/mycrouch/door-status-card` with the type **Dashboard**.
3. Install **Door Status Card** and reload your browser.

### Manual

Copy `door-status-card.js` to `/config/www/` and add it as a dashboard resource (`/local/door-status-card.js`, type **JavaScript module**).

## Configuration

```yaml
type: custom:door-status-card
title: Doors
hours: 24          # motion history window
battery_low: 20    # %, for percentage battery sensors
doors:
  - name: Front door
    entity: binary_sensor.front_door
    lock: lock.front_door
    battery: binary_sensor.front_door_battery_low
  - name: Garage
    entity: binary_sensor.garage_door
    kind: garage
  - name: Laundry
    entity: binary_sensor.laundry_door
    screen: binary_sensor.laundry_screen_door
    screen_battery: sensor.laundry_screen_door_battery
motion:
  - name: Lounge
    entity: binary_sensor.lounge_motion
    battery: binary_sensor.lounge_motion_battery_low
```

| Door option | What it does |
| --- | --- |
| `entity` | Required. The door's open/closed sensor (or a `cover`). |
| `screen` | The door's security screen sensor. |
| `lock` | The door's lock. |
| `battery`, `screen_battery` | Battery level (%) or low-battery binary sensor for the door and screen sensors. |
| `kind` | `door` (default) or `garage` for the garage door drawing. Detected automatically for covers and garage door sensors. |
| `name` | Label. Defaults to the sensor's name. |

## Related projects

| Project | What it is |
| --- | --- |
| [alarm-mode-card](https://github.com/mycrouch/alarm-mode-card) | Alarm panel card with your own icons and labels per mode |
| [temperature-overview-card](https://github.com/mycrouch/temperature-overview-card) | Every room's temperature and humidity, tiles or list |
| [fridge-status-card](https://github.com/mycrouch/fridge-status-card) | All your fridges: doors, temperatures, express freeze and filters due |
| [water-tank-card](https://github.com/mycrouch/water-tank-card) | Connected rainwater tanks with litres, level trend, rain and soil moisture |
| [house-energy-card](https://github.com/mycrouch/house-energy-card) | Isometric house view of solar, grid and home power |

## Licence

MIT © Jason Crouch
