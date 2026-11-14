const assets = import.meta.glob('../assets/competition-logos/*', {
  eager: true,
  import: 'default',
  query: '?url',
});

export default Object.fromEntries(Object.entries(assets).map(([filePath, url]) => [filePath.split('/').pop(), url]));
