export const driveScript = `
(function () {
  if (location.hostname !== 'app.checkbilet.ru') return;
  var script = document.createElement('script');
  script.async = true;
  script.setAttribute('data-cmp-ab', '2');
  script.src = 'https://emrld.ltd/NjIxOTMy.js?t=621932';
  document.head.appendChild(script);
})();
`;
