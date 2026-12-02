/*
 * Where to look, learned from earlier runs (see data/easter-eggs/runs/).
 * Keep it current: the review (`npm run eggs:review`) lists the pages that
 * contributed to new eggs, and sites that keep blocking go in BLOCKED_SITES.
 */

/**
 * Pages that list many easter eggs and keep growing as players find more.
 * Every run re-reads them first: comparing them with the known list is the
 * cheapest way to find what's new.
 */
export const HUB_PAGES = [
  'https://gta.wiki/w/Secrets_and_Easter_Eggs_in_GTA_VI',
  'https://beebom.com/gta-6-easter-eggs/',
  'https://vicecitydb.org/easter-eggs',
  'https://theloadout.com/gta-6-easter-eggs-23-secrets-players-have-found-in-leonida',
  'https://gta6wiki.eu/easter-eggs/',
  'https://gta6info.com/wiki/Easter_Eggs',
  'https://space4games.com/en/games-en/gta-6-easter-eggs-secrets-guide/',
  'https://gtascoop.com/guides/gta-6-easter-eggs-and-secrets/',
  'https://vice-city.app/secrets',
  'https://gta6map.city/secrets/references-cameos/',
  'https://en.gamerpapers.com/gta-6-hidden-details-players-found/',
  'https://games.gg/grand-theft-auto-vi/guides/grand-theft-auto-6-easter-eggs-and-secrets-known-clues/',
  'https://pro-gamer.gg/gta-6-waink-locations-guide-all-31-landmarks-35-curiosities-you-wainker-trophy/',
  'https://gtaculture.com/collectibles/gta-6-waink-locations',
  'https://www.sportsdunia.com/gaming/gta-6-easter-eggs-list',
  'https://detonated.com/gta-6-easter-eggs/',
  'https://www.gta-companion.com/guides/garage-codes',
  'https://www.powerpyx.com/?p=374049',
  'https://www.gtabase.com/gta-6/map/?feature=easter-eggs',
  'https://gta6bugs.com/collectibles/waink-locations',
  'https://duuro.net/blog/gta-6-waink-locations',
  'https://www.powerpyx.com/gta-6-all-curiosities-scan-locations/',
  'https://beebom.com/gta-6-cameos/',
];

/** Sites that publish fetchable per-egg guides; good for confirming one egg. */
export const GOOD_SITES = [
  'gta.wiki',
  'beebom.com',
  'vicecitydb.org',
  'gta6bugs.com',
  'gta6wiki.eu',
  'gta6info.com',
  'gta6.house',
  'theloadout.com',
  'games.gg',
  'dexerto.com',
  'videogameschronicle.com',
  'gamerant.com',
  'gtaculture.com',
  'gtabase.com',
  'whatculture.com',
  'gamingbible.com',
  'kotaku.com',
  'dreadcentral.com',
];

/** They refuse automated fetches (403/402/405): use their search snippets only as leads. */
export const BLOCKED_SITES = [
  'gamespot.com',
  'ign.com',
  'game8.co',
  'polygon.com',
  'sportskeeda.com',
  'destructoid.com',
  'tweaktown.com',
  'progameguides.com',
  'querobolsa.com.br',
  'mobalytics.gg',
  'metaforge.app',
  'esports.gg',
  'theclick.gg',
  'gamestar.de',
  'gamepro.de',
  'keengamer.com',
  'soapcentral.com',
  'imfdb.org',
  'mensjournal.com',
  'gtaforums.com',
  'fandom.com',
  'xboxachievements.com',
  'alcasthq.com',
  'raiderking.com',
  'bloody-disgusting.com',
  'egamersworld.com',
  'bloodyelbow.com',
  'billboard.com',
  'x.com',
];

/**
 * Themes for `--focus auto`, in rotation: each run picks the one searched
 * least recently. Add a theme when a new kind of easter egg shows up.
 */
export const THEMES = [
  'paranormal and unexplained: cryptids, ghosts, aliens and UFOs, cults, murder mysteries, creepy or unexplained places and sounds',
  'references to films, TV series, music, books and celebrities (homages, parodies, lookalikes, famous scenes recreated)',
  'references to earlier Rockstar games (GTA III, Vice City, San Andreas, Liberty City, GTA IV, GTA V, Red Dead Redemption 1 and 2, Bully, Max Payne, Manhunt) and Rockstar developer jokes, cameos and hidden messages',
  'hidden interiors and secret rooms, unique one-off NPC encounters and random events, and secrets in the in-game phone, apps, social media, TV, radio, websites, signs, billboards and graffiti',
  'underwater and off-shore secrets: shipwrecks, sea creatures, sunken objects, islands and things only reachable by boat, plane or helicopter',
  'secret missions, hidden questlines, bunkers, codes and puzzles, unlockables (vehicles, weapons, outfits) obtained in unusual ways',
  'jokes in shops, clothing, vehicles, weapons, menus, loading screens, achievements and trophies, plus parodies of real brands, companies and politics',
];
