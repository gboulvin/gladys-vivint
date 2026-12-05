# Vivint

Vivint-Alarm für Gladys: Panel scharf/unscharf schalten, Tür-/Fenster- und Bewegungssensoren, Türschlösser, Thermostate und Kamera-Vorschaubilder.

## Funktionsweise

Vivint hat keine lokale API: Die Integration nutzt die **Vivint-Cloud** (derselbe Dienst wie die Vivint-App und die Home-Assistant-Integration [ha-vivint](https://github.com/natekspencer/ha-vivint)). Der Dienst ist in den **USA und in Kanada** verfügbar.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Vivint** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist.

## Konfiguration

1. Besorgen Sie ein OAuth-**Refresh-Token** Ihres Vivint-Kontos (das, das die Home-Assistant-Integration nach der Anmeldung inklusive MFA speichert) und fügen Sie es in das Feld **Refresh-Token** ein. Nutzen Sie nach Möglichkeit einen eigenen Vivint-Benutzer.
2. Wählen Sie das **Aktualisierungsintervall** (standardmäßig 60 s, mindestens 30 s).
3. Speichern. Vivint erneuert das Token bei jeder Nutzung: Die Integration behält das neueste in ihrem privaten Volume. Fügen Sie nur dann ein neues Token ein, wenn der Verbindungsstatus ein Problem meldet.

## Geräte

Öffnen Sie den Tab **Erkennung** und fügen Sie hinzu, was Sie möchten:

- **Alarm** (einer pro Partition): Schalter `Scharf (abwesend)` und `Scharf (zu Hause)` (ausschalten = unscharf) und eine schreibgeschützte Anzeige `Alarm ausgelöst`.
- **Schlösser**: ver-/entriegeln, schwache Batterie.
- **Thermostate**: Temperatur, Luftfeuchtigkeit und Zieltemperatur (Heiz-, im Kühlmodus Kühl-Sollwert).
- **Sensoren**: Tür-/Fenster- und Bewegungssensoren, schwache Batterie. Andere Typen (Wasser, Frost...) werden noch nicht angezeigt.
- **Kameras**: letztes Vorschaubild (ein Bild, kein Videostream).

## Szenen und Dashboards

Auslöser: **Alarmstatus geändert** (Filter nach Alarm und neuem Status), **Sensor ausgelöst**, **Schloss geändert**, **Gerät offline**.

Aktionen: **Alarm scharf schalten** (abwesend oder zu Hause), **Alarm unscharf schalten** (ein Panel oder alle, liefert die Anzahl) und **Vivint jetzt aktualisieren**.

Widget **Vivint-Alarm**: Alarmstatus, Live-Kacheln der Schlösser und Schaltflächen scharf/unscharf.

## Einschränkungen

Das Scharfschalten läuft über den REST-Endpunkt der Cloud, den Vivint aus Kompatibilitätsgründen behält. Temperaturen der API werden als °F gelesen. Beides beruht auf dem Code der Home-Assistant-Integration und wurde noch nicht an einem echten Panel geprüft: Bitte melden Sie Abweichungen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-vivint/issues).
