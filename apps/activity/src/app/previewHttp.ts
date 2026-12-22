// Imported before the API client captures fetch. Leave local Vite previews intact.
if (import.meta.env.MODE === 'pr-preview') {
  let config = {
    invertActionKeys: false,
    enableSounds: false,
    enableArrowKeys: false,
    enableSpaceKey: false,
  };
  let theme = 'default';
  const original = window.fetch.bind(window);
  const simulate = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      input instanceof Request ? input.url : String(input),
      location.href,
    );
    if (url.origin === location.origin && !url.pathname.startsWith('/api/'))
      return original(input, init);
    if (url.pathname.endsWith('/user-config')) {
      if (init?.body)
        config = { ...config, ...(await new Request(input, init).json()) };
      return Response.json({ data: config });
    }
    if (url.pathname.includes('/theme')) {
      if (init?.body) theme = (await new Request(input, init).json()).theme;
      return Response.json({ data: { theme } });
    }
    if (url.pathname.endsWith('/ws-session')) {
      const { game } = await new Request(input, init).json();
      return Response.json({
        data: { token: 'preview', roomKey: 'preview-' + game },
      });
    }
    if (url.pathname.endsWith('/presence') || url.pathname.endsWith('/list'))
      return Response.json({ data: [] });
    return Response.json(
      { message: 'Recurso indisponível no preview' },
      { status: 404 },
    );
  };
  window.fetch = Object.assign(simulate, { preconnect: original.preconnect });
}
export {};
