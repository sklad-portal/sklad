(function() {
    const CLOUD_URL = 'https://script.google.com/macros/s/AKfycbzVNORFqYrG-Z2GUCIJM3I--X1BtwXuA61e4k9K2qpCOu1RYULq1z8XfGJfTUBOxGly/exec;
    const SYNC_KEYS = [
        'wh_portal_projects_v1',
        'wh_portal_1c_reports_v1',
        'wh_portal_passports_v2',
        'wh_portal_kpi_last_session_v2',
        'wh_portal_hidden_cards_v1',
        'wh_portal_hidden_projs_v1'
    ];

    function showCloudStatus(text, bg) {
        let badge = document.getElementById('cloudSyncBadge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'cloudSyncBadge';
            badge.style.cssText = 'position:fixed; bottom:12px; right:14px; z-index:9999; padding:5px 11px; border-radius:99px; font-size:11px; font-weight:700; box-shadow:0 2px 8px rgba(0,0,0,0.15); transition:0.2s; pointer-events:none; font-family:system-ui,sans-serif;';
            document.addEventListener('DOMContentLoaded', () => document.body.appendChild(badge));
            if (document.body) document.body.appendChild(badge);
        }
        badge.textContent = text;
        badge.style.background = bg || '#eff6ff';
        badge.style.color = '#1e3a8a';
        badge.style.border = '1px solid #bfdbfe';
    }

    function splitChunks(str, size) {
        const res = [];
        for (let i = 0; i < str.length; i += size) res.push(str.slice(i, i + size));
        return res.length ? res : [''];
    }

    function pushKeyToCloud(key, value) {
        showCloudStatus('⏳ Сохранение в облако...', '#fef3c7');
        const chunks = splitChunks(String(value || ''), 42000);
        fetch(CLOUD_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ key, chunks })
        }).then(() => {
            showCloudStatus('☁️ Облако актуально', '#dcfce7');
        }).catch(() => {
            showCloudStatus('⚠️ Офлайн (сохранено локально)', '#fee2e2');
        });
    }

    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function(key, value) {
        origSetItem(key, value);
        if (SYNC_KEYS.includes(key)) {
            pushKeyToCloud(key, value);
        }
    };

    async function pullAllFromCloud() {
        showCloudStatus('🔄 Синхронизация с облаком...', '#eff6ff');
        try {
            const resp = await fetch(CLOUD_URL + '?t=' + Date.now());
            const rawMap = await resp.json();
            let changed = false;

            SYNC_KEYS.forEach(key => {
                let assembled = null;
                if (rawMap[key] !== undefined) {
                    assembled = rawMap[key];
                } else if (rawMap[key + '__part_0'] !== undefined) {
                    let idx = 0, buf = '';
                    while (rawMap[key + '__part_' + idx] !== undefined) {
                        buf += rawMap[key + '__part_' + idx];
                        idx++;
                    }
                    assembled = buf;
                }
                if (assembled !== null && assembled !== '' && localStorage.getItem(key) !== assembled) {
                    origSetItem(key, assembled);
                    changed = true;
                }
            });

            showCloudStatus('☁️ Облако актуально', '#dcfce7');
            if (changed && !sessionStorage.getItem('cloud_reloaded_once')) {
                sessionStorage.setItem('cloud_reloaded_once', '1');
                location.reload();
            } else {
                sessionStorage.removeItem('cloud_reloaded_once');
            }
        } catch (e) {
            showCloudStatus('⚠️ Локальный режим', '#f1f5f9');
        }
    }

    pullAllFromCloud();
})();
