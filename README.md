# Digitales Serviceheft (Prototyp)

Fahrzeug-Serviceheft, dessen Daten komplett im Link auf einer NFC-Karte (NTAG216) stehen. Kein Server, keine Datenbank: die Daten liegen hinter dem `#` und werden nicht an den Host geschickt.

- Lesen: jedes Android, iPhone XS+ (Karte antippen, öffnet die Seite)
- Schreiben: Chrome auf Android direkt; iPhone über eine NFC-App (Link kopieren, als URL schreiben)
- Offline nach dem ersten Öffnen (Service Worker)

`qrcode.js`: qrcode-generator 1.4.4, MIT, (c) Kazuhiko Arase.
