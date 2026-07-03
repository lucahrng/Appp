# Faktencheck-Inbox

Findet Falschinformationen zu Ernährung/Fitness/Gesundheit auf YouTube (und optional
TikTok/Instagram), bewertet sie nach Reichweite & Relevanz und hilft, daraus eine
Richtigstellung zu bauen.

## In 15 Minuten live schalten

### 1. Supabase-Projekt anlegen (kostenlos)
1. Auf [supabase.com](https://supabase.com) ein neues Projekt erstellen.
2. Im Dashboard unter **SQL Editor** den kompletten Inhalt von `supabase/schema.sql`
   einfügen und ausführen. Das legt die Tabellen `myths`, `candidates`,
   `feedback_events` an und befüllt `myths` mit zwei Beispiel-Mythen.
3. Unter **Project Settings → API** die Werte `Project URL`, `anon public key` und
   `service_role key` kopieren.

### 2. Projekt zu GitHub pushen
```bash
cd faktencheck-app
git init && git add . && git commit -m "init"
# Repo auf GitHub anlegen, dann:
git remote add origin <dein-repo-url>
git push -u origin main
```

### 3. Auf Vercel deployen
1. Auf [vercel.com](https://vercel.com) → "New Project" → das GitHub-Repo importieren.
2. Unter **Environment Variables** eintragen (siehe `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `YOUTUBE_API_KEY` ([Google Cloud Console](https://console.cloud.google.com) →
     "YouTube Data API v3" aktivieren → API-Key erstellen, kostenlos bis 10.000
     Einheiten/Tag)
   - `INGEST_SECRET` (ein beliebiger, selbst gewählter Zufallsstring)
3. Deploy klicken. Du bekommst einen Link wie `https://faktencheck-inbox.vercel.app`.

### 4. Mythen-Embeddings einmalig berechnen
Bevor der Ingest-Job matchen kann, brauchen die Mythen in der Datenbank ein Embedding:
```bash
curl -X POST https://deine-app.vercel.app/api/embed-myths \
  -H "x-ingest-secret: DEIN_INGEST_SECRET"
```
Das musst du nach jedem neuen Eintrag in `myths` einmal erneut aufrufen (überspringt
automatisch Mythen, die schon ein Embedding haben).

### 5. Videos einsammeln
Der Ingest-Job läuft über `/api/ingest` (POST, geschützt mit `INGEST_SECRET`) und
deckt YouTube, TikTok und Instagram ab:
```bash
curl -X POST https://deine-app.vercel.app/api/ingest \
  -H "x-ingest-secret: DEIN_INGEST_SECRET"
```
Die Antwort enthält `{ inserted, errors }` — schau dir `errors` an, falls z.B. ein
API-Key fehlt oder ein Apify-Actor ein anderes Antwortformat liefert als erwartet.

Damit das **laufend** passiert statt nur einmalig, in Vercel unter **Settings → Cron
Jobs** einen Cron anlegen (z.B. stündlich), der diesen Endpoint aufruft. Vercel Cron
ist im Free-Tier mit täglichen Jobs enthalten, für stündlich braucht es ein
Cron-Add-on oder einen externen Trigger wie [cron-job.org](https://cron-job.org)
(kostenlos), der den curl-Aufruf übernimmt.

### TikTok/Instagram: Apify einrichten
1. Account bei [apify.com](https://apify.com) anlegen (kostenloses Kontingent reicht
   zum Testen).
2. Im Apify Store einen TikTok- bzw. Instagram-Hashtag-Scraper suchen (Standard in
   `.env.example`: `clockworks/tiktok-scraper` und `apify/instagram-hashtag-scraper`
   — beide können sich ändern, im Zweifel im Store nach "TikTok Scraper" /
   "Instagram Hashtag Scraper" suchen und die Actor-ID aus der URL übernehmen).
3. `APIFY_TOKEN` (Account → Settings → Integrations) und ggf. eigene Actor-IDs in
   die Vercel Env Vars eintragen.
4. **Wichtig:** Jeder Actor liefert leicht unterschiedliche Feldnamen zurück (z.B.
   `text` vs. `caption`, `diggCount` vs. `likes`). Das Mapping dafür steht in
   `app/api/ingest/route.ts` im TikTok- bzw. Instagram-Block — nach dem ersten
   Testlauf prüfen, ob die Felder passen, und bei Bedarf an die tatsächliche
   Actor-Doku anpassen.

## Was jetzt funktioniert
- Live-Inbox mit Annehmen/Ablehnen, persistiert in Supabase
- Ranking nach Priorität (Reichweite + Relevanz-Konfidenz + Aktualität), Logik in
  `lib/scoring.ts`, transparent nachvollziehbar
- **YouTube-Suche + TikTok/Instagram via Apify**, alle drei Plattformen abgedeckt
- **Semantisches Matching per Embeddings** (`lib/embeddings.ts`, OpenAI
  `text-embedding-3-small`) statt reinem Keyword-Vergleich — erkennt auch
  umformulierte Falschaussagen und reduziert False Positives, weil es auf
  inhaltlicher statt wörtlicher Ähnlichkeit basiert. `MATCH_CONFIDENCE_THRESHOLD`
  in `lib/scoring.ts` ist der zentrale Hebel dafür und muss nach den ersten
  echten Läufen kalibriert werden (siehe Kommentar dort)
- pgvector-Spalte + optionale SQL-Matchfunktion (`match_myths`) in
  `supabase/schema.sql` für den Fall, dass client-seitiges Matching bei größeren
  Datenmengen zu langsam wird
- Korrektur-Baustein (Hook, Argumentation, Quellen) pro Mythos, direkt in der App
- CSV-Export der angenommenen Vorschläge
- Feedback-Log (`feedback_events`) als Basis für einen späteren Lern-Loop

## Was du noch ergänzen könntest
- **Feedback-Loop wirklich nutzen**: `feedback_events` auswerten und
  `MATCH_CONFIDENCE_THRESHOLD` pro Mythos automatisch nachjustieren, wenn ein
  Mythos auffällig oft abgelehnt wird.
- **Transkripte für Videos ohne Untertitel/Caption**: Whisper API zur
  Audio-Transkription vorschalten, bevor die Embedding-Berechnung läuft — aktuell
  wird bei TikTok/Instagram nur die Caption genutzt, bei YouTube Titel+Beschreibung.
- **Mythen-Datenbank erweitern**: einfach neue Zeilen in `myths` einfügen (Claim,
  Fakt, Quellen, Hook, Argumentationsschritte) und danach `/api/embed-myths`
  aufrufen — die App übernimmt den Rest automatisch.
