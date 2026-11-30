// Свой адрес: портреты сайта лежат в кеше без разрешения читать точки, и такой ответ воркеру не подошёл бы.
export const img = (id: number, kind: 'borderless' | 'emoji') => `https://cdn.brawlify.com/brawlers/${kind}/${16_000_000 + id}.png?scan`;
