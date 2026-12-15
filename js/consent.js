/* Cookie consent: Google Consent Mode defaults are set in the page head, this only records the visitor's answer. */
(function () {
    'use strict';
    var banner = document.getElementById('consent-banner');
    var GRANT = { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' };
    var choice = null;
    try { choice = localStorage.getItem('consent'); } catch (e) { /* private mode */ }
    function store(v) { try { localStorage.setItem('consent', v); } catch (e) { /* private mode */ } }

    if (choice === 'granted') gtag('consent', 'update', GRANT); // returning visitor who said yes
    if (!choice) banner.hidden = false;

    document.getElementById('consent-yes').addEventListener('click', function () {
        store('granted'); banner.hidden = true; gtag('consent', 'update', GRANT);
    });
    document.getElementById('consent-no').addEventListener('click', function () {
        store('denied'); banner.hidden = true;
    });
})();
