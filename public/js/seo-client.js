// Fragment links identify application state, never public search pages.
(() => {
  const robots = document.querySelector('meta[name="robots"]');
  const update = () => {
    const privateView = /^#(?:board=|verify=|admin(?:$|[=&])|demo$)/.test(location.hash);
    robots.content = privateView
      ? 'noindex, nofollow, nosnippet'
      : 'index, follow, max-image-preview:large';
  };
  update();
  addEventListener('hashchange', update);
})();
