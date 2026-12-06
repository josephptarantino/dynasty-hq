/* Website build only (copied by scripts/make_site.sh; never part of the Claude artifact).
   There is no server and no account: every setting lives in the visitor's own browser, so nobody can change anything for anyone else.
   Visitors: view-only. They can explore, but nothing they change is saved (index.html: VIEWONLY).
   Owner: opening the private owner link once (?owner=<key>) marks THIS browser as the owner's; settings then save here.
   Only the key's SHA-256 is in this file. ?viewer turns owner mode off again on this browser. */
window.DHQ_SITE = 1;
(function () {
  const OWNER_SHA256 = 'ca21af00697484eda4771edc25d14c0fc354b779125051f8f976b5eb2ad43fdf';
  const q = new URLSearchParams(location.search);
  const clean = () => history.replaceState(null, '', location.pathname + location.hash);
  if (q.has('viewer')) { try { localStorage.removeItem('dhq_owner'); } catch (e) { } clean(); return; }
  const key = q.get('owner'); if (!key || !(window.crypto && crypto.subtle)) return;
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)).then(buf => {
    const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (hex === OWNER_SHA256) { try { localStorage.setItem('dhq_owner', '1'); } catch (e) { } }
    clean(); location.reload();
  });
})();
