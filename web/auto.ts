// Режим приложения «Драфт» на Mac: чтение начинается само, выбирать окно и нажимать ничего не надо.
export const AUTO = typeof location !== 'undefined' && location.hash === '#auto';
if (AUTO) {
  history.replaceState(null, '', location.href.split('#')[0]);
  // iPad подключили заново, приложение открыло новое окно: прежнее закрывается, драфт лежит в общем хранилище
  const c = new BroadcastChannel('bs-auto'); c.onmessage = () => window.close(); c.postMessage('here');
}
