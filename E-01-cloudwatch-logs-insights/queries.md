# 5 Query essenziali per CloudWatch Log Insights

Tutte le query presuppongono log JSON strutturati prodotti con `logger.mjs` (campi: `level`, `requestId`, `route`, `method`, `statusCode`, `durationMs`, `error.message`).

---

## 1. Trovare subito errori 5xx e log di livello ERROR

Ideale durante un incidente in produzione per isolare gli ultimi errori con `requestId` e causa.

```text
fields @timestamp, level, requestId, method, route, statusCode, durationMs, error.message
| filter level = "ERROR" or statusCode >= 500
| sort @timestamp desc
| limit 25
```

---

## 2. Individuare richieste lente sopra i 500 ms

Utile per scoprire chiamate bloccate su query database lente o API esterne senza timeout.

```text
fields @timestamp, requestId, method, route, statusCode, durationMs
| filter durationMs > 500
| sort durationMs desc
| limit 30
```

---

## 3. Calcolare latenza media e percentili p50, p95 e p99 per endpoint

Il percentile `p95` rivela i colli di bottiglia percepiti dagli utenti reali molto meglio della semplice media.

```text
filter ispresent(durationMs) and ispresent(route)
| stats count() as requests,
        avg(durationMs) as avgMs,
        pct(durationMs, 50) as p50Ms,
        pct(durationMs, 95) as p95Ms,
        pct(durationMs, 99) as p99Ms
  by route
| sort p95Ms desc
```

---

## 4. Misurare i Cold Start su AWS Lambda

Interroga i record automatici `REPORT` emessi dal runtime AWS Lambda (`@initDuration` è presente solo durante un cold start).

```text
filter @type = "REPORT"
| stats count() as totalInvocations,
        count(@initDuration) as coldStarts,
        (count(@initDuration) / count()) * 100 as coldStartPct,
        avg(@initDuration) as avgInitMs,
        max(@initDuration) as maxInitMs,
        pct(@duration, 95) as p95DurationMs
```

---

## 5. Riepilogo traffico ed errori 4xx/5xx per rotta

Offre una vista sintetica della salute dell'API suddivisa per endpoint.

```text
filter ispresent(route) and ispresent(statusCode)
| stats count() as totalRequests,
        sum(statusCode >= 200 and statusCode < 300) as ok2xx,
        sum(statusCode >= 400 and statusCode < 500) as client4xx,
        sum(statusCode >= 500) as server5xx
  by route, method
| sort server5xx desc, totalRequests desc
```
