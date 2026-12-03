/* Налаштування WebRTC-серверів для онлайн-гри (бета).
 * STUN допомагає з'єднатись напряму; TURN потрібен, коли напряму не виходить (мобільні мережі, суворі роутери).
 * Нижче: публічний тестовий TURN Open Relay (metered.ca): безкоштовний, але без гарантій.
 * Для надійності: зареєструйся на metered.ca (безкоштовний тариф), створи TURN-ключ і заміни блок turn:* своїми
 * username/credential. Ці значення в браузері все одно видно всім, це нормально для TURN з лімітом трафіку. */
window.MS_ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'turn:global.relay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:global.relay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
];
