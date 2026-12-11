/* Build unified autocomplete list from all decks + classic tech names */
(function () {
  const seen = new Set();
  const list = [];

  if (Array.isArray(window.DECKS)) {
    for (const deck of window.DECKS) {
      for (const card of deck.cards) {
        const name = card[0];
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(name);
        }
      }
    }
  }

  const extras = [
    'Apple', 'Google', 'Amazon', 'Microsoft', 'Meta', 'Tesla', 'SpaceX',
    'Adobe', 'Salesforce', 'Shopify', 'Databricks', 'Snowflake', 'Palantir',
    'Slack', 'Zoom', 'Dropbox', 'Box', 'Twilio', 'Square', 'Block'
  ];
  for (const name of extras) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(name);
    }
  }

  window.ALL_NAMES = list.sort((a, b) => a.localeCompare(b));
})();
