# KNSB Wedstrijdmonitor — generieke versie 1

Zelfstandige monitor op basis van de eerder geteste KNSB-deelnemers-API. Geen browserinstallatie, database of API-token nodig. De bestaande NK-monitor wordt niet gewijzigd. Deze repository begint leeg; de oude nulmeting en historie blijven in de oude repository.

## Eenmalige installatie

1. Maak een **nieuwe** GitHub-repository `KNSB_Wedstrijdmonitor` met standaardbranch `main`. Upload de inhoud van deze ZIP naar de root (niet de bovenliggende map). Upload `public`, `scripts`, `snapshots`, `test`, `package.json` en `README.md`. De `.gitignore` is optioneel.
2. GitHub webupload kan verborgen mappen weigeren. Maak via **Add file → Create new file** het bestand `.github/workflows/monitor.yml` aan, open het meegeleverde bestand in een teksteditor (Finder: Cmd+Shift+punt), plak de volledige inhoud en commit naar `main`. Als het bestand al correct is geüpload, sla deze stap over.
3. Ga naar **Settings → Pages**, kies bij Source **GitHub Actions**. Controleer of Actions is toegestaan en de workflow naar `main` mag schrijven (geen branchregel die de bot blokkeert).
4. Open **Actions → KNSB Wedstrijdmonitor → Run workflow** en kies `main`.
5. Voeg eerst één wedstrijd toe (zie hieronder). Controleer de logs en de gepubliceerde site. Pas daarna activeer je **Settings → Secrets and variables → Actions → Variables → New repository variable**, naam `KNSB_MONITOR_ENABLED`, waarde `true`.
6. Controleer een volgende geplande uitvoering en de laatste succesvolle meting op de website. Voor een repository `Berri97/KNSB_Wedstrijdmonitor` is de verwachte Pages-URL `https://berri97.github.io/KNSB_Wedstrijdmonitor/`.

**Privacy:** GitHub Pages is doorgaans openbaar, ook wanneer de bronrepository privé is (afhankelijk van het abonnement). Deze toepassing bewaart namen, categorieën, verenigingen, deelnemers-ID's en statusgeschiedenis in Git. Bij een openbare repository zijn ook de snapshots en de Git-historie toegankelijk. Controleer doel, grondslag, bewaartermijn en KNSB-voorwaarden vóór publicatie; wees extra terughoudend bij jeugdwedstrijden. Gebruik deze openbare opzet niet voor gegevens die niet openbaar mogen zijn. Een afgeschermde omgeving is niet inbegrepen. Geen geheimen of tokens invoeren.

## Wedstrijd toevoegen

Kies in het workflowformulier:

| Veld | Voorbeeld |
|---|---|
| mode | add |
| wedstrijd_url | https://inschrijven.schaatsen.nl/#/wedstrijd/3b13cea7-60ce-4671-8df2-281db73d723f/deelnemers |
| wedstrijd_naam | NK Allround 2026 |
| gender | men (mannen), women (vrouwen), all (iedereen) |
| interval | 5, 15, 30 of 60 |
| end_date | 2026-12-28 (laatste monitordag, Nederlandse tijd) |

Klik **Run workflow**. De URL wordt gevalideerd, de UUID wordt uit de link gehaald en de bron wordt tweemaal opgehaald. Beide genormaliseerde antwoorden moeten overeenkomen. De wedstrijd moet minimaal één geselecteerde inschrijving bevatten. Bij succes ontstaat een nulmeting zonder mutaties, een snapshot, een wedstrijdregistervermelding en een eigen dashboard. Bij een fout wordt niets toegevoegd. Dezelfde wedstrijd-ID kan niet tweemaal worden toegevoegd; kies dus vooraf de juiste selectie. Voor Allround en Sprint met verschillende ID's voer je het formulier tweemaal uit. De knop op het dashboard opent het GitHub-formulier; alleen een gebruiker met schrijfrechten kan toevoegen.

## Monitoring

- Een centrale workflow wordt om de vijf minuten ingepland (op minuten 02, 07, enz.). Per wedstrijd wordt gekeken of het gekozen interval sinds de laatste poging verstreken is. GitHub garandeert geen exact interval; vertragingen, overgeslagen runs en wachtrijen zijn mogelijk. Bij veel wedstrijden kan de sequentiële uitvoering te lang duren; deze eerste versie is bedoeld voor een beperkt aantal gelijktijdige wedstrijden.
- `mode=update` start handmatig een controle van alle niet-verlopen wedstrijden, ongeacht interval of repositoryvariabele. De overige formuliervelden worden genegeerd.
- Status 0/1/2 = onbevestigd/bevestigd/afgemeld. `reserve: null` of `0` = geen reserve. Het systeem identificeert inschrijvingen op wedstrijd-ID + groep-ID + deelnemer-ID. Een persoon in meerdere groepen telt als meerdere inschrijvingen. Een groepswissel verschijnt als verwijderd/nieuw, niet als afzonderlijk type.
- `men` gebruikt H-categorieën; `women` D- en V-categorieën. Bij onbekende categorieën stopt een geslachtsgefilterde controle. `all` houdt alle categorieën bij. Groepsnamen en aantallen komen uit de bron; er is geen aanname van exact twee groepen.
- Een bronfout houdt de vorige stand en historie intact. Andere wedstrijden worden wel verwerkt. Een waarschuwing verschijnt in het dashboard en de workflow meldt een fout na publicatie. Een verdwenen groep, lege geselecteerde lijst of minder dan 80% overlap in een groep met minstens vijf eerdere inschrijvingen blokkeert de update. Dit kan ook legitieme grote wijzigingen blokkeren: controleer dan handmatig de bron. Er is nog geen override of beheerformulier om een bestaande wedstrijd te wijzigen, verwijderen of heractiveren.
- Na de einddatum stopt de broncontrole van die wedstrijd en toont de site de status Gearchiveerd. De data blijven bewaard. Zet `KNSB_MONITOR_ENABLED` op `false` om alle geplande controles te stoppen; handmatige runs blijven mogelijk. Schakel desgewenst de workflow zelf uit als er geen actieve wedstrijden meer zijn.
- De inschrijfdeadline is niet hetzelfde als de einddatum en wordt nog niet automatisch opgehaald. De monitor bewaart alleen waargenomen veranderingen; tussentijdse mutaties kunnen gemist worden.

## Bestanden

- `public/data/index.json`: wedstrijdregister met tellingen en status.
- `public/data/<wedstrijd-id>.json`: actuele inschrijvingen en cumulatief logboek.
- `snapshots/<wedstrijd-id>/<tijdstip>.json`: iedere succesvolle meting, inclusief nulmeting.
- `scripts/model.mjs`: validatie, normalisatie, vergelijking en planning.
- `scripts/monitor.mjs`: toevoegen, ophalen en opslaan.
- `.github/workflows/monitor.yml`: formulier, planning, Git-opslag en Pages-publicatie.

## Testen

`npm test` met Node.js 22 of hoger; geen npm-installatie nodig. Voor deze versie zijn de tests lokaal uitgevoerd en de parser is ook gecontroleerd met de opgeslagen API-antwoorden van NK Allround en Sprint. Andere wedstrijdtypen en de nieuwe GitHub-workflow zijn nog niet live gevalideerd. Test een nieuw type wedstrijd eerst handmatig via `add` en controleer de tellingen tegen de officiële bron. Geen live KNSB-gegevens meegeleverd in de ZIP.

Voor lokale weergave: `python3 -m http.server 8000 --directory public`, open http://localhost:8000. Niet via een los `file://` HTML-bestand: het dashboard laadt JSON via HTTP.
