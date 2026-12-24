# Digitales Serviceheft (Prototyp)

Fahrzeug-Serviceheft, dessen Daten komplett im Link auf einer NFC-Karte (NTAG216) stehen. Kein Server, keine Datenbank: die Daten liegen hinter dem `#` und werden nicht an den Host geschickt.

- Lesen: jedes Android, iPhone XS+ (Karte antippen, öffnet die Seite)
- Schreiben: Chrome auf Android direkt; iPhone über eine NFC-App (Link kopieren, als URL schreiben)
- Offline nach dem ersten Öffnen (Service Worker)

`qrcode.js`: qrcode-generator 1.4.4, MIT, (c) Kazuhiko Arase.

## Datenformat v2 (`codec.js`)
- Arithmetische Kodierung; Text über ein Byte-Modell (Ordnung 1, adaptiv) mit allgemeiner deutsch/englischer Buchstabenstatistik als Startwert. Beliebiger Text bleibt verlustfrei.
- Datum und km als Differenz zum vorigen Eintrag, wiederholte Art/Werkstatt/Notiz als Verweis.
- Link-Zeichensatz mit 81 Zeichen statt base64. Neue Links beginnen mit `#*`, alte v1-Links werden weiter gelesen.
- Eingefroren: Änderungen am Modell machen alte Karten unlesbar, dafür neue Versionsmarke vergeben.
- Buchstabenstatistik abgeleitet aus [wordfreq](https://github.com/rspeer/wordfreq) (Daten CC BY-SA 4.0).
