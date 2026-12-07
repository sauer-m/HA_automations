# Zigbee2MQTT Keller (lokale App)

Kopie der offiziellen App `486e6e9b_zigbee2mqtt` (config.json aus github.com/zigbee2mqtt/hassio-zigbee2mqtt,
Image `ghcr.io/zigbee2mqtt/zigbee2mqtt-{arch}`), damit ein zweites Zigbee-Netz in HA laufen kann.

- Koordinator: TI LAUNCHXL-CC26X2R1 (Z-Stack ZNP) am Olimex ESP32-PoE, `tcp://192.168.1.214:6638` (ESPHome `uart_tcp`)
- Daten: `/config/zigbee2mqtt-keller`, MQTT-Topic `zigbee2mqtt_keller`, Kanal 25 (Hauptnetz 11, Thread 15)
- Kein Socat-Port 8485 (den belegt die Haupt-App)
- **Update:** `version` hier auf die Version der Haupt-App setzen (gleiches Image-Tag), dann in HA
  „Nach Updates suchen“ und die App aktualisieren. Kein Auto-Update.
