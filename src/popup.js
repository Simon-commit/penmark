// Offer the right buttons for the active tab.
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  const url = (tab && tab.url) || '';
  if (!/^https:\/\/docs\.google\.com\/document\//.test(url)) return;
  const onDoc = /\/document\/(?:u\/\d+\/)?d\//.test(url);
  document.getElementById('ondoc').classList.remove('hidden');
  document.getElementById('offdoc').classList.add('hidden');
  if (!onDoc) document.getElementById('replay').classList.add('hidden');
  const send = batch => chrome.tabs.sendMessage(tab.id, { type: 'penmark-run', batch }, () => {
    void chrome.runtime.lastError; // the tab may need a reload right after installing
    window.close();
  });
  document.getElementById('replay').onclick = () => send(false);
  document.getElementById('batch').onclick = () => send(true);
});
