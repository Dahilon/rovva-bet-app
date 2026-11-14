# Competition identity and logo assets

Rovva competition IDs are the stable identity used by the UI. A sportsbook or data provider ID is an adapter mapping only; provider feeds may omit artwork or use different names without changing the Rovva identity or its saved image.

`scripts/import-competition-logos.mjs` imports artwork for the catalog IDs it can match from ESPN's public sports metadata. It stores images locally under `src/assets/competition-logos/` and writes `src/data/competitionLogoManifest.json`. The manifest records source endpoints, source competition IDs, image URLs, source update dates, hashes, and a rights status. It is a vendored asset catalog, not a runtime dependency on ESPN.

The script intentionally leaves an entry out when the endpoint has no verified matching mark. Generic filters such as friendlies may not have their own competition logo. The UI should use a neutral initials fallback in those cases rather than a club mark or unrelated trophy.

## Rights status

The imported ESPN images are third-party marks, and the public metadata endpoint does not grant Rovva commercial, app-store, or sportsbook display rights. Every imported entry is labeled `review-required-third-party-mark`. They are loaded only in Vite development mode; production renders the neutral fallback. Treat these assets as prototype research only until Rovva obtains written permission or a suitable license. A downloadable image is not evidence of reuse rights. Keep a per-image source record and replace the status only after documented clearance.

The current import matches 44 of 52 configured source mappings. The basketball sidebar entries shown in the app are all mapped (20/20), including CBB, WNBA, NBA, the European domestic leagues, and Japan's B.League. Eight configured soccer competitions still have no verified image from the current source mapping: Ethiopia Premier League, Friendlies, USL Championship, Paraguay Segunda, Botola Pro, Copa do Brasil, Taça de Portugal, and CONCACAF Nations League. The wider sports sidebar still contains competitions that are not in the importer's source map; those intentionally retain their initials fallback until an accurate logo source is identified.

Each image has a source page and a locally recorded source URL/hash. Source availability only establishes that the file was retrievable and matched the competition; it does not establish permission for Rovva to publish it. Some basketball marks are from official league/federation pages, and some are from third-party catalogs or archives. All remain `review-required-third-party-mark` and development-only until rights are documented. For example, EuroLeague and VTB provide official brand pages, while LNBP/LKL badges came from third-party catalogs. Do not infer a commercial license from those sources.

The visible sidebar name `Slovenia Liga OTP` is the current competition branding. Its internal historical key remains `slovenia-liga-oti` to avoid breaking event/filter identity; provider mappings should target that stable key until a deliberate ID migration is planned. Britain's current competition is labeled `Super League Basketball` rather than the obsolete `British Super League` name.

## Updating the local cache

Run `npm run logos:import` to refresh the mapped competition assets. The importer validates image host, content type, signature, and size; no provider credentials are needed. Add new stable Rovva IDs and source mappings to the script as competitions are added. For production, prefer assets delivered with a written license by the relevant rights holder or a separately licensed sports-media catalog.
